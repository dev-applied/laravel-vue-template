<?php

declare(strict_types=1);

namespace Modules\Files\Http\Controllers;

use App\Exceptions\AppException;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Modules\Files\Http\Requests\StoreFileRequest;
use Modules\Files\Http\Resources\FileResource;
use Modules\Files\Models\File;
use Modules\Files\Support\FileAccess;
use Modules\Files\Support\FileScanner;
use Modules\Files\Support\StorageQuota;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FileController extends Controller
{
    public function __construct(
        private readonly FileAccess $access,
        private readonly FileScanner $scanner,
        private readonly StorageQuota $quota,
    ) {}

    /**
     * JSON metadata. This is what an upload client polls while waiting for the
     * presigned-S3 path to finish generating variants: `url`/`view`/`download`
     * all return binary or a redirect and can never be polled.
     */
    public function show(Request $request, File $file): JsonResponse
    {
        $this->assertCanView($request, $file);

        return response()->json(['file' => new FileResource($file)]);
    }

    /**
     * A link an <img src> or <a href> can load, for a file this user may view.
     *
     * Those requests cannot carry an Authorization header, so the permission
     * check happens here and the link itself is the proof that it passed.
     * Anybody holding the link can load the file until it expires.
     */
    public function link(Request $request, File $file, string $size = 'original'): JsonResponse
    {
        $this->assertCanView($request, $file);

        $minutes = (int) config('files.link_minutes', 30);

        // Signed without the host, then made absolute: a proxy that changes the
        // host or scheme on the way in would otherwise break every signature.
        $path = URL::temporarySignedRoute(
            'files.signed',
            now()->addMinutes($minutes),
            ['file' => $file->getKey(), 'size' => $size],
            absolute: false,
        );

        return response()->json([
            'url' => URL::to($path),
            // Seconds from now, not a timestamp: the caller's clock may be wrong.
            'expires_in' => $minutes * 60,
        ]);
    }

    /**
     * The file behind a signed link. No user here: the `signed` middleware has
     * already checked that link() issued this exact URL and it has not expired.
     *
     * $file is the raw id on purpose. Route-model binding runs before `signed`,
     * so a bound model answered 404 for a missing id and 403 for a real one,
     * which let anybody count the files.
     */
    public function signed(string $file, string $size): BinaryFileResponse|RedirectResponse|StreamedResponse
    {
        return $this->send(File::query()->findOrFail($file), $size);
    }

    public function url(Request $request, File $file, string $size = 'original'): BinaryFileResponse|RedirectResponse|StreamedResponse
    {
        $this->assertCanView($request, $file);

        return $this->send($file, $size);
    }

    public function view(Request $request, File $file): BinaryFileResponse|RedirectResponse|StreamedResponse
    {
        return $this->url($request, $file);
    }

    /**
     * Always sent by the app, never a redirect to the bucket. The caller is an
     * XHR ($file.download), and one redirected to a bucket needs a CORS rule
     * and an exposed Content-Disposition header before it can save anything.
     */
    public function download(Request $request, File $file, string $size = 'original'): StreamedResponse
    {
        $this->assertCanView($request, $file);

        return Storage::disk($file->disk)->download($file->pathForSize($size), $file->name);
    }

    public function store(StoreFileRequest $request): JsonResponse
    {
        $upload = $request->file('file');

        // Both checks run BEFORE anything is written. A refusal that happens
        // after the bytes land is a cleanup problem, not a guard.
        if ($reason = $this->scanner->refuse($upload)) {
            throw new AppException($reason, 422);
        }

        if ($reason = $this->quota->refuse($request->user()?->getKey(), (int) ($upload->getSize() / 1000))) {
            throw new AppException($reason, 413);
        }

        $file = DB::transaction(fn (): File => File::upload(
            $upload,
            folderId: $request->input('folder_id'),
        ));

        return response()->json(['file' => new FileResource($file)]);
    }

    public function destroy(Request $request, File $file): JsonResponse
    {
        // Deleting also unlinks the bytes (File::deleting), so this is the
        // destructive half and gets its own decision rather than reusing view.
        abort_unless($this->access->canDelete($file, $request->user()), 404);

        $file->delete();

        return response()->json()->setStatusCode(204);
    }

    /**
     * 404, not 403, on a refusal.
     *
     * File ids are sequential, so a 403 here answers "this id exists" for every
     * id a caller cares to try — the enumeration is the whole attack this
     * module was open to. A refusal and a missing row are indistinguishable.
     */
    protected function assertCanView(Request $request, File $file): void
    {
        abort_unless($this->access->canView($file, $request->user()), 404);
    }

    /** Redirect to a temporary URL when the disk supports one, else stream the bytes. */
    private function send(File $file, string $size): BinaryFileResponse|RedirectResponse|StreamedResponse
    {
        $disk = Storage::disk($file->disk);
        $path = $file->pathForSize($size);

        if ($disk->providesTemporaryUrls()) {
            return response()->redirectTo($disk->temporaryUrl($path, now()->addMinutes(5)));
        }

        return $disk->download($path, $file->name);
    }
}
