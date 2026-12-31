<?php

declare(strict_types=1);

use Illuminate\Support\Facades\Route;
use Modules\Files\Http\Controllers\FileController;
use Modules\Files\Models\File;

// Literal-prefixed routes are registered BEFORE the greedy
// `/files/{file}/{size?}` — otherwise that pattern swallows `/files/view/5`
// as file="view", size="5" and the route 404s on model binding. The template
// this module was extracted from had exactly that bug.

// The only sizes a link is issued for or opens. The size is copied into the
// signed URL, and one that ended in an encoded question mark hid `expires` from
// the check, so the link never ran out.
$sizes = ['original', ...array_keys(File::SIZES)];

// No auth:sanctum: an <img src> or <a href> cannot send the header. The
// signature is the credential, and only /files/link hands one out. Relative,
// to match how FileController::link() signs.
//
// Outside the api rate limit, which counts by IP address when there is no user:
// everybody in one office shared the 1,000 a minute, and past it their pictures
// broke. /files/link still counts, per user, and no other link opens anything.
Route::get('/files/signed/{file}/{size}', [FileController::class, 'signed'])
    ->middleware('signed:relative')
    ->withoutMiddleware('throttle:api')
    ->whereIn('size', $sizes)
    ->name('files.signed');

Route::middleware('auth:sanctum')->group(function () use ($sizes) {
    Route::get('/files/meta/{file}', [FileController::class, 'show'])->name('files.show');
    Route::get('/files/link/{file}/{size?}', [FileController::class, 'link'])->whereIn('size', $sizes)->name('files.link');
    Route::get('/files/view/{file}', [FileController::class, 'view'])->name('files.view');
    Route::get('/files/download/{file}/{size?}', [FileController::class, 'download'])->name('files.download');
    Route::get('/files/{file}/{size?}', [FileController::class, 'url'])->name('files.url');

    Route::post('/files', [FileController::class, 'store'])->name('files.store');
    Route::delete('/files/{file}', [FileController::class, 'destroy'])->name('files.destroy');
});
