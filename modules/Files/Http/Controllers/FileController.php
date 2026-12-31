<?php

declare(strict_types=1);

namespace Modules\Files\Http\Controllers;

use App\Exceptions\AppException;
use App\Http\Controllers\Controller;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Filesystem\AwsS3V3Adapter;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Modules\Files\Http\Requests\StoreFileRequest;
use Modules\Files\Http\Resources\FileResource;
use Modules\Files\Models\File;
use Modules\Files\Support\FileAccess;
use Modules\Files\Support\FileScanner;
use Modules\Files\Support\StorageQuota;
use Symfony\Component\HttpFoundation\HeaderUtils;
use Symfony\Component\HttpFoundation\StreamedResponse;

class FileController extends Controller
{
    /**
     * The types a browser may open. Anything else is saved instead, because an
     * uploaded page or SVG can carry a script that would run as this app.
     */
    private const OPENS_IN_BROWSER = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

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

        // At least one: zero or less would issue a link that has already run out.
        $minutes = max(1, (int) config('files.link_minutes', 30));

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
    public function signed(Request $request, string $file, string $size): RedirectResponse|StreamedResponse
    {
        // `signed` accepts a URL with no expiry, and every link issued here has one.
        abort_unless($request->has('expires'), 403);

        return $this->send(File::query()->findOrFail($file), $size);
    }

    public function url(Request $request, File $file, string $size = 'original'): RedirectResponse|StreamedResponse
    {
        $this->assertCanView($request, $file);

        return $this->send($file, $size);
    }

    public function view(Request $request, File $file): RedirectResponse|StreamedResponse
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

        return $this->stream($file, $size, 'attachment');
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
        if (! $this->access->canDelete($file, $request->user())) {
            throw $this->notFound($file);
        }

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
        if (! $this->access->canView($file, $request->user())) {
            throw $this->notFound($file);
        }
    }

    /** What route-model binding throws for a missing row, so the two read alike. */
    private function notFound(File $file): ModelNotFoundException
    {
        return (new ModelNotFoundException)->setModel(File::class, [$file->getKey()]);
    }

    /**
     * Redirect to the bucket on S3, else stream the bytes.
     *
     * S3 and no other disk that can sign a URL: S3 puts the type and
     * disposition into the signature, and the others ignore both.
     */
    private function send(File $file, string $size): RedirectResponse|StreamedResponse
    {
        $disk        = Storage::disk($file->disk);
        $disposition = in_array($file->type, self::OPENS_IN_BROWSER, true) ? 'inline' : 'attachment';

        if ($disk instanceof AwsS3V3Adapter) {
            return response()->redirectTo($disk->temporaryUrl($file->pathForSize($size), now()->addMinutes(5), [
                'ResponseContentType'        => $file->type,
                'ResponseContentDisposition' => $this->dispositionHeader($file, $disposition),
            ]));
        }

        return $this->stream($file, $size, $disposition);
    }

    private function stream(File $file, string $size, string $disposition): StreamedResponse
    {
        return Storage::disk($file->disk)->response($file->pathForSize($size), headers: [
            // The type the disposition was decided on, not one the disk guesses.
            'Content-Type'           => $file->type,
            'Content-Disposition'    => $this->dispositionHeader($file, $disposition),
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function dispositionHeader(File $file, string $disposition): string
    {
        // The header takes no slash in either name, and no % in the ASCII one.
        $name     = str_replace(['/', '\\'], '-', $file->name);
        $fallback = str_replace(['/', '\\', '%'], '-', Str::ascii($name));

        // A name written only in Chinese or emoji leaves nothing but its
        // extension, or nothing at all, and an empty fallback is refused.
        if ($fallback !== $name && mb_trim(pathinfo($fallback, PATHINFO_FILENAME)) === '') {
            $fallback = mb_rtrim('file.'.pathinfo($fallback, PATHINFO_EXTENSION), '.');
        }

        return HeaderUtils::makeDisposition($disposition, $name, $fallback);
    }
}
