<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\File as Disk;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Modules\Files\Models\File;

/**
 * An <img src> or <a href> cannot send an Authorization header, so the page
 * asks for a signed link first (authenticated, authorized) and the browser
 * loads that link with no credentials at all.
 *
 * The disk here is a real local one, not Storage::fake(): the fake registers a
 * temporary-URL callback, so every read would redirect and no test would ever
 * see the bytes.
 */
beforeEach(function () {
    $this->root = storage_path('framework/testing/disks/signed-links-'.Str::random(12));

    config(['filesystems.default' => 'local']);
    Storage::set('local', Storage::build(['driver' => 'local', 'root' => $this->root]));

    $this->owner = User::factory()->create();
    $this->file  = File::factory()->create([
        'created_by_id'    => $this->owner->id,
        'disk'             => 'local',
        'name'             => 'photo.jpg',
        'path'             => 'uploads/photo/photo.jpg',
        'responsive_paths' => [
            'original'  => 'uploads/photo/photo.jpg',
            'thumbnail' => 'uploads/photo/photo_thumbnail.jpg',
        ],
    ]);

    Storage::disk('local')->put('uploads/photo/photo.jpg', 'original bytes');
    Storage::disk('local')->put('uploads/photo/photo_thumbnail.jpg', 'thumbnail bytes');
});

afterEach(function () {
    Disk::deleteDirectory($this->root);
});

/** Ask for a link as $user, then forget them: the next request is anonymous. */
function signedLink(User $user, File $file, string $size = 'thumbnail'): string
{
    $url = test()->actingAs($user, 'sanctum')
        ->getJson("/api/v1/files/link/{$file->id}/{$size}")
        ->assertOk()
        ->json('url');

    app('auth')->forgetGuards();

    return $url;
}

test('a signed link serves the requested size with no authorization header', function () {
    $response = $this->get(signedLink($this->owner, $this->file));

    $this->assertGuest('sanctum');
    $response->assertOk();
    expect($response->streamedContent())->toBe('thumbnail bytes');

    $original = $this->get(signedLink($this->owner, $this->file, 'original'));
    expect($original->streamedContent())->toBe('original bytes');
});

test('a link lasts thirty minutes unless the project changes files.link_minutes', function () {
    $this->freezeSecond();

    $this->actingAs($this->owner, 'sanctum')
        ->getJson("/api/v1/files/link/{$this->file->id}/thumbnail")
        ->assertOk()
        ->assertJsonPath('expires_in', 1800);

    config(['files.link_minutes' => 1]);

    $response = $this->actingAs($this->owner, 'sanctum')
        ->getJson("/api/v1/files/link/{$this->file->id}/thumbnail")
        ->assertOk()
        ->assertJsonPath('expires_in', 60);

    parse_str((string) parse_url($response->json('url'), PHP_URL_QUERY), $query);
    expect((int) $query['expires'])->toBe(now()->addMinute()->getTimestamp());
});

test('a lifetime below one minute is raised to one', function (int $minutes) {
    // Zero or less issued a link that had already run out.
    config(['files.link_minutes' => $minutes]);

    $response = $this->actingAs($this->owner, 'sanctum')
        ->getJson("/api/v1/files/link/{$this->file->id}/thumbnail")
        ->assertOk()
        ->assertJsonPath('expires_in', 60);

    $this->get($response->json('url'))->assertOk();
})->with([0, -5]);

test('an expired link is refused', function () {
    $url = signedLink($this->owner, $this->file);

    $this->travel(29)->minutes();
    $this->get($url)->assertOk();

    $this->travel(2)->minutes();
    $this->get($url)->assertForbidden();
});

test('no link is issued for a size that is not on the list', function (string $size) {
    // `x%3F` was copied into the link as `x??expires=...`. The browser then sent
    // a parameter named `?expires`, the signature still matched, and a link with
    // no `expires` never runs out.
    $this->actingAs($this->owner, 'sanctum')
        ->getJson("/api/v1/files/link/{$this->file->id}/{$size}")
        ->assertNotFound()
        ->assertJsonMissingPath('url');
})->with(['x%3F', 'thumbnail%3F', 'x', 'Thumbnail', 'original%0A']);

test('a signed link opens only a size that is on the list', function () {
    $signed = fn (string $size): string => URL::temporarySignedRoute(
        'files.signed', now()->addMinutes(30), ['file' => $this->file->id, 'size' => $size], absolute: false,
    );

    $this->get($signed('x'))->assertNotFound();
    $this->get($signed('x?'))->assertNotFound();
    $this->get($signed('thumbnail'))->assertOk();

    // Good signature, no expiry the check can read: what `thumbnail%3F` minted.
    $this->get($signed('thumbnail?'))->assertForbidden();
    $this->get(URL::signedRoute('files.signed', ['file' => $this->file->id, 'size' => 'thumbnail'], absolute: false))
        ->assertForbidden();
});

test('every size on the list is issued, opens and runs out', function (string $size) {
    $url = signedLink($this->owner, $this->file, $size);
    $this->get($url)->assertOk();

    $this->travel(31)->minutes();
    $this->get($url)->assertForbidden();
})->with(['original', ...array_keys(File::SIZES)]);

test('a tampered link is refused', function () {
    $url   = signedLink($this->owner, $this->file);
    $other = File::factory()->create(['created_by_id' => $this->owner->id, 'disk' => 'local', 'path' => 'uploads/photo/photo.jpg']);

    $this->get($url)->assertOk();

    // Another file, another size, a later expiry, no signature at all.
    $this->get(str_replace("/signed/{$this->file->id}/", "/signed/{$other->id}/", $url))->assertForbidden();
    $this->get(str_replace('/thumbnail?', '/original?', $url))->assertForbidden();
    $this->get(preg_replace('/expires=\d+/', 'expires='.now()->addYear()->getTimestamp(), $url))->assertForbidden();
    $this->get(Str::before($url, '?'))->assertForbidden();
});

test('a refused link answers the same for a real id and a missing one', function () {
    // Route-model binding runs before the signature check, so a bound {file}
    // answered 404 for a missing id and 403 for a real one: anybody, signed in
    // or not, could count the files. Ids are sequential.
    $real    = $this->get("/api/v1/files/signed/{$this->file->id}/thumbnail?signature=nope");
    $missing = $this->get('/api/v1/files/signed/999999/thumbnail?signature=nope');

    expect($real->status())->toBe(403)
        ->and($missing->status())->toBe(403);
});

test('a link to a file that has since been deleted is a 404', function () {
    $url = signedLink($this->owner, $this->file);
    $this->file->delete();

    $this->get($url)->assertNotFound();
});

test('no link is issued for a file the user cannot view', function () {
    $path = "/api/v1/files/link/{$this->file->id}/thumbnail";

    // The owner first, so a 404 below means refused rather than no such route.
    $this->actingAs($this->owner, 'sanctum')->getJson($path)->assertOk();

    $this->actingAs(User::factory()->create(), 'sanctum')
        ->getJson($path)
        ->assertNotFound()
        ->assertJsonMissingPath('url');
});

test('no link is issued to a guest', function () {
    $this->getJson("/api/v1/files/link/{$this->file->id}/thumbnail")->assertUnauthorized();
});

test('an api token in the query string opens nothing', function () {
    // How every file link used to be built. Nothing ever read the token, and
    // nothing may start to: a URL ends up in logs, history and referrers.
    $token = $this->owner->createToken('test')->plainTextToken;

    $this->withToken($token)->getJson("/api/v1/files/meta/{$this->file->id}")->assertOk();
    app('auth')->forgetGuards();
    $this->flushHeaders();

    $id    = $this->file->id;
    $query = '?token='.urlencode($token);

    foreach (["download/{$id}/thumbnail", "view/{$id}", "link/{$id}/thumbnail", "{$id}/thumbnail"] as $path) {
        $this->getJson("/api/v1/files/{$path}{$query}")->assertUnauthorized();
    }

    $this->getJson("/api/v1/files/signed/{$id}/thumbnail{$query}")->assertForbidden();
});

/** Make $test->file one kind of file, stored on the local disk. */
function storeAs(string $name, string $type, string $contents = 'some bytes'): void
{
    $path = "uploads/kind/{$name}";
    Storage::disk('local')->put($path, $contents);
    test()->file->update(['name' => $name, 'type' => $type, 'path' => $path, 'responsive_paths' => ['original' => $path]]);
}

dataset('kinds of file', [
    'jpeg' => ['a.jpg', 'image/jpeg', 'inline'],
    'png'  => ['a.png', 'image/png', 'inline'],
    'gif'  => ['a.gif', 'image/gif', 'inline'],
    'webp' => ['a.webp', 'image/webp', 'inline'],
    // Both can carry a script, which would run as this app.
    'svg'  => ['a.svg', 'image/svg+xml', 'attachment'],
    'html' => ['a.html', 'text/html', 'attachment'],
    'pdf'  => ['a.pdf', 'application/pdf', 'attachment'],
    'text' => ['a.txt', 'text/plain', 'attachment'],
]);

test('a picture opens in the browser and anything else is saved', function (string $name, string $type, string $disposition) {
    storeAs($name, $type);

    $signed = $this->get(signedLink($this->owner, $this->file, 'original'));
    $this->actingAs($this->owner, 'sanctum');
    $view = $this->get("/api/v1/files/view/{$this->file->id}");
    $file = $this->get("/api/v1/files/{$this->file->id}/original");

    foreach ([$signed, $view, $file] as $response) {
        $response->assertOk()
            ->assertHeader('Content-Disposition', "{$disposition}; filename={$name}")
            ->assertHeader('X-Content-Type-Options', 'nosniff');
        expect($response->headers->get('Content-Type'))->toStartWith($type);
    }

    // Asked for as a download, a picture is saved too.
    $this->get("/api/v1/files/download/{$this->file->id}/original")
        ->assertHeader('Content-Disposition', "attachment; filename={$name}")
        ->assertHeader('X-Content-Type-Options', 'nosniff');
})->with('kinds of file');

test('a page uploaded under a picture type is never sent as a page', function () {
    // The type of a presigned upload is whatever the uploader said it was.
    storeAs('a.html', 'image/png', '<!doctype html><script>alert(1)</script>');

    $this->get(signedLink($this->owner, $this->file, 'original'))
        ->assertOk()
        ->assertHeader('Content-Type', 'image/png')
        ->assertHeader('X-Content-Type-Options', 'nosniff');
});

test('a disk whose temporary urls cannot carry the headers is not redirected to', function () {
    // Only S3 signs a type and disposition into its URL. A local disk with
    // `serve` on ignores both and would open an uploaded page in the browser.
    Storage::fake('local');
    expect(Storage::disk('local')->providesTemporaryUrls())->toBeTrue();
    storeAs('a.html', 'text/html');

    $this->get(signedLink($this->owner, $this->file, 'original'))
        ->assertOk()
        ->assertHeader('Content-Disposition', 'attachment; filename=a.html');
});

test('a file name that is not a legal header value is still served', function () {
    storeAs('a.pdf', 'application/pdf');
    // Str::ascii() turns the fraction into "1/2", and a slash is refused.
    $this->file->update(['name' => 'plans/ré½su%mé.pdf']);

    $signed = $this->get(signedLink($this->owner, $this->file, 'original'))->assertOk();
    expect($signed->headers->get('Content-Disposition'))
        ->toStartWith('attachment; filename=')
        ->toContain("filename*=utf-8''plans-r%C3%A9%C2%BDsu%25m%C3%A9.pdf");

    $this->actingAs($this->owner, 'sanctum')->get("/api/v1/files/download/{$this->file->id}")->assertOk();
});

/**
 * Where a signed link to $test->file goes once the file is on S3. Signing a
 * bucket URL is local arithmetic, so the real driver runs here with made-up
 * keys and no network.
 *
 * @return array{string, array<string, string>}
 */
function bucketUrl(): array
{
    config(['filesystems.disks.s3' => [
        'driver' => 's3', 'key' => 'key', 'secret' => 'secret', 'region' => 'us-east-1', 'bucket' => 'client-files',
    ]]);
    Storage::forgetDisk('s3');
    test()->file->update(['disk' => 's3']);

    $location = test()->get(signedLink(test()->owner, test()->file, 'original'))
        ->assertRedirect()
        ->headers->get('Location');
    parse_str((string) parse_url($location, PHP_URL_QUERY), $query);

    return [$location, $query];
}

/** Written with escapes, so an editor or a diff cannot change what they are. */
dataset('names with no ascii form', [
    'chinese, no extension'   => ["\u{5408}\u{540C}", 'file', '%E5%90%88%E5%90%8C'],
    'emoji, no extension'     => ["\u{1F389}", 'file', '%F0%9F%8E%89'],
    'chinese with extension'  => ["\u{5408}\u{540C}.pdf", 'file.pdf', '%E5%90%88%E5%90%8C.pdf'],
    'spaces between the rest' => ["\u{5408} \u{540C}", 'file', '%E5%90%88%20%E5%90%8C'],
]);

test('a name with no ascii form is served under it, with a plain fallback', function (string $name, string $fallback, string $encoded) {
    storeAs('a.pdf', 'application/pdf');
    $this->file->update(['name' => $name]);
    $header = "attachment; filename={$fallback}; filename*=utf-8''{$encoded}";

    $this->get(signedLink($this->owner, $this->file, 'original'))->assertOk()->assertHeader('Content-Disposition', $header);
    $this->actingAs($this->owner, 'sanctum')
        ->get("/api/v1/files/download/{$this->file->id}")
        ->assertOk()
        ->assertHeader('Content-Disposition', $header);
})->with('names with no ascii form');

test('on s3 a name with no ascii form is signed into the bucket url', function (string $name, string $fallback, string $encoded) {
    storeAs('a.pdf', 'application/pdf');
    $this->file->update(['name' => $name]);

    expect(bucketUrl()[1]['response-content-disposition'])
        ->toBe("attachment; filename={$fallback}; filename*=utf-8''{$encoded}");
})->with('names with no ascii form')->skip(
    fn () => ! class_exists(League\Flysystem\AwsS3V3\AwsS3V3Adapter::class),
    'league/flysystem-aws-s3-v3 is required to sign a bucket URL'
);

test('on s3 a signed link redirects to a bucket url that fixes the type and disposition', function (string $name, string $type, string $disposition) {
    storeAs($name, $type);
    [$location, $query] = bucketUrl();

    expect($location)->toContain('client-files')->toContain("uploads/kind/{$name}")
        ->and($query)->toHaveKey('X-Amz-Signature')
        // Signed, so the uploader's own Content-Type on the object is ignored.
        ->and($query['response-content-type'] ?? null)->toBe($type)
        ->and($query['response-content-disposition'] ?? null)->toBe("{$disposition}; filename={$name}");
})->with('kinds of file')->skip(
    // module:add installs the S3 driver only for the s3-presigned variant.
    fn () => ! class_exists(League\Flysystem\AwsS3V3\AwsS3V3Adapter::class),
    'league/flysystem-aws-s3-v3 is required to sign a bucket URL'
);

test('an office behind one address cannot run out of pictures', function () {
    // The signed route has no user, so the api limit counted everybody at one
    // address together.
    RateLimiter::for('api', fn (Request $request) => Limit::perMinute(3)->by($request->ip()));
    $url = signedLink($this->owner, $this->file);

    foreach (range(1, 6) as $_) {
        $this->get($url)->assertOk();
    }

    // The limit itself is on: every other file route still counts.
    $this->actingAs($this->owner, 'sanctum');
    $statuses = array_map(fn () => $this->getJson("/api/v1/files/meta/{$this->file->id}")->status(), range(1, 4));
    expect($statuses)->toContain(200)->toContain(429);
});

test('a download is sent by the app itself, even from a disk with temporary urls', function () {
    // downloadFile() reads this response with an XHR. Redirected to a bucket,
    // that XHR needs a CORS rule and an exposed Content-Disposition header, and
    // without them it fails after the file was already allowed.
    Storage::fake('local');
    Storage::disk('local')->put('uploads/photo/photo.jpg', 'original bytes');
    expect(Storage::disk('local')->providesTemporaryUrls())->toBeTrue();

    $response = $this->actingAs($this->owner, 'sanctum')
        ->get("/api/v1/files/download/{$this->file->id}/original")
        ->assertOk()
        ->assertDownload('photo.jpg');

    expect($response->streamedContent())->toBe('original bytes');
});

test('an uploaded file can be opened through a signed link', function () {
    $id = $this->actingAs($this->owner, 'sanctum')
        ->postJson('/api/v1/files', ['file' => UploadedFile::fake()->create('notes.txt', 1, 'text/plain')])
        ->assertOk()
        ->json('file.id');

    $this->get(signedLink($this->owner, File::query()->findOrFail($id), 'original'))
        ->assertOk()
        ->assertDownload('notes.txt');
});
