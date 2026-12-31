# Files

File uploads with generated image variants, signed view/download, and the Vue
half that drives them — upload field, dropzone, upload button, lightbox, and the
`$file` global.

## Install

```sh
php artisan module:add Files
```

**`storage`** — one option, chosen at install:

| Choice | What happens |
| --- | --- |
| `local` (default) | Multipart POST to the app, variants generated in the request. |
| `s3-presigned` | Client PUTs straight to S3 against a presigned URL; variants generated afterwards by `PUT /files/process/{file}`. Adds `PresignedUploadController` and `Routes/s3.php`. |

Needs `imagine/imagine` (variant generation) and the npm packages `heic-to`
(iPhone photos arrive as HEIC) and `mime-matcher`. `module:add` records all of
them.

## Endpoints

| Route | Purpose |
| --- | --- |
| `POST /api/v1/files` | Upload (local variant). |
| `GET /api/v1/files/meta/{file}` | JSON metadata — the only pollable one, which is why it exists separately. |
| `GET /api/v1/files/link/{file}/{size?}` | Issues a signed link: `{url, expires_in}`, in seconds. See "Links to files". |
| `GET /api/v1/files/signed/{file}/{size}` | What that link points at. Needs a valid signature, not a sign-in. On S3 a redirect to the bucket, on any other disk sent by the app. |
| `GET /api/v1/files/view/{file}` | The same, for a signed-in request. |
| `GET /api/v1/files/download/{file}/{size?}` | The file as an attachment, always sent by the app. A redirect to a bucket would break `$file.download`, which is an XHR. |
| `GET /api/v1/files/{file}/{size?}` | Greedy catch-all; registered LAST on purpose. |
| `DELETE /api/v1/files/{file}` | Deletes the row **and the stored bytes**. |
| `POST /api/v1/files/generate-presigned-url` | s3-presigned only. |
| `PUT /api/v1/files/process/{file}` | s3-presigned only; generates variants. Idempotent. |

The literal-prefixed routes are registered **before** the greedy
`/files/{file}/{size?}`. Reverse them and that pattern swallows `/files/view/5`
as `file="view", size="5"` and the route 404s on model binding. The template this
module was extracted from had exactly that bug.

## Authorization

**Every file route is authorized through `Support\FileAccess`, and the shipped
default gives you only your own files.**

The module previously had none. Each route was `auth:sanctum` plus a bare
route-model bind, and `files.id` is sequential — so any authenticated user could
walk `/files/download/1..N` and read every file in the system, then `DELETE` any
of them, which unlinks the stored bytes as well as the row.

It is a seam rather than a fixed rule because a file's audience is a property of
whatever it is attached to, and only the project knows that. An avatar is
world-readable, a signed contract is not, and both are rows in this one table.

```php
// AppServiceProvider::register()
$this->app->singleton(FileAccess::class, InvoiceFileAccess::class);
```

```php
class InvoiceFileAccess implements FileAccess
{
    public function canView(File $file, ?Authenticatable $user): bool
    {
        return $user?->can('view', $file->invoice) ?? false;
    }

    public function canDelete(File $file, ?Authenticatable $user): bool
    {
        return $user?->can('update', $file->invoice) ?? false;
    }
}
```

Details worth knowing:

- **The default is `OwnerFileAccess`** — the uploader recorded by `WhoDidIt`
  (`created_by_id`, per `config/who-did-it.php`) and nobody else. It keeps the
  case that always works with no configuration and denies the rest rather than
  guessing. The first denial in a request logs a line naming this section.
- **A file with no recorded uploader is denied to everyone**, not shared with
  everyone. That covers rows written by a queue job or a seeder, where there was
  no `Auth::id()` to record.
- **A refusal is `404`, never `403`.** Ids are sequential, so a 403 answers
  "this id exists" for every id a caller cares to try — the enumeration IS the
  attack. A refusal and a missing row are indistinguishable, in the body as well
  as the status.
- **Delete asks separately from view** (`canDelete`), because deleting removes
  the bytes.
- **`process` is gated too.** It was the same bare bind, and it runs real image
  processing on demand.

- **A signed link is checked when it is issued, not when it is opened.** Taking
  somebody's access away, or signing them out, does not cancel a link they
  already have. It stops working when it expires.

Tests that create files with a factory must set the owner —
`File::factory()->create(['created_by_id' => $user->id])` — because a row built
outside a request records no uploader.

## Links to files

`<img src>` and `<a href>` cannot send an `Authorization` header, so a page
asks for a signed link first. `GET /files/link/{file}/{size}` runs the
`FileAccess` check and returns a URL that opens that one file at that one size,
with no sign-in, for 30 minutes. A changed or expired URL is a `403`, and a size
other than `original` or a key of `File::SIZES` is a `404`. The API token never
goes into a URL.

Set the lifetime with `FILES_LINK_MINUTES` in `.env`, or `link_minutes` in a
published `config/files.php`. Anything below 1 counts as 1.

**A JPEG, PNG, GIF or WebP opens in the browser. Every other type is saved**,
PDF, SVG and HTML included, because an uploaded page or SVG can carry a script
that would run as this app. The stored type decides, and it is sent with the
file: on S3 it is signed into the bucket URL, so the type the uploader gave the
object does not count. Only S3 can do that, so a disk of any other kind is sent
by the app, even one that can sign a temporary URL.

The signed route is outside the `api` rate limit. It has no user, so that limit
counted everybody behind one office address together, and past it their pictures
broke. `/files/link` still counts, per user.

In a template, use a component. Both take a file id and replace a link that has
run out, so a page left open for hours keeps working:

```vue
<AppFileImage :file-id="photo.id" image-size="medium" width="300" />
<AppFileLink :file-id="contract.id">{{ contract.name }}</AppFileLink>
<AppFileLink :file-id="contract.id" button icon="open_in_new" />
```

`AppFileImage` takes every `v-img` prop except `src`. `image-size` is
`thumbnail` (the default), `medium`, `large` or `original`. A picture that
cannot be loaded shows a broken-picture icon in its place.

In code, `$file.open(id)` opens a picture in a new tab and saves anything else.
`$file.download(id)` always saves, and takes a size as its second argument.
`$file.link(id, size)` resolves to a bare link to a picture. Do not store that
link: it expires. It does not suit `<video>` or an iframe, because the app sends
no byte ranges and sends everything but a picture to be saved.

**Upgrading from 0.1.0:** `$file.url(id, size)` and `fileUrl()` are gone. They
put the API token in a `?token=` parameter that nothing read, so every link was
a `401`. Replace `<v-img :src="$file.url(id)">` with `<AppFileImage
:file-id="id">`, and `<a :href="$file.url(id)">` with `<AppFileLink
:file-id="id">`. `$file.download(id)` used to save the thumbnail and now saves
the file that was uploaded. `AppFileUploadBtn` used to read a `max-size` you
passed as megabytes and now reads it as bytes, the unit of its default.

## Sizes

`files.size` counts whole thousands of bytes, so 1 KB is 1,000 bytes everywhere
this module shows a size, and a file below that reads "Less than 1 KB". Use
`size_formatted` from the API or `$file.formatFileSize(bytes)`; they give the
same text. The `max-size` of `AppFileDropzone` is in the same megabytes. The
`max-size` of `AppFileUpload` and `AppFileUploadBtn` is in bytes.

## Frontend

| Piece | Use |
| --- | --- |
| `AppFileImage` | A stored picture, by file id. |
| `AppFileLink` | A link or button that opens a stored file, by file id. |
| `AppFileUpload` | A form field. Emits the created file. Says so when a file is attached that this user may not open, and so does `AppFileDropzone`. |
| `AppFileDropzone` | Drag-and-drop, multiple files, progress. |
| `AppFileUploadBtn` | The button-only variant. |
| `AppLightBoxImage` | Click-to-enlarge. |
| `useFileUpload` | The composable underneath all of them — `onProgress`, `folderId`. |
| `useFileLink` | The composable under `AppFileImage` and `AppFileLink`: a signed link as a ref. |
| `useFile` / `$file` | `link`, `open`, `download` and `formatFileSize`. |

Two `.d.ts` files, and the split is deliberate: `types.d.ts` is a MODULE file (it
has a top-level import) because augmenting `ComponentCustomProperties` requires
one, and `shims.d.ts` is a SCRIPT file (no top-level import/export) because
`declare module "mime-matcher"` for an untyped package requires that. Swap them
and one silently does nothing while the other SHADOWS Vue's own types — the
second mistake produced 823 errors.

## Not included

- **A virus scanner.** There is a `FileScanner` seam and a null default — see
  below — but no engine ships with the module.
- **A quota by default.** There is a per-uploader cap, off unless configured.
- **A folder BROWSER.** `folder_id` is recorded on every upload through both
  paths, returned on the resource and indexed — but the module ships no UI for
  navigating folders, and no folders table. It deliberately does not own one:
  it stores the id the project's folder feature supplied, and the project's own
  listing filters on it.

  Until 2026-08-25 this bullet said the id was "threaded through the upload
  path", and it was not. Both paths SENT it and the server had no column, no
  fillable entry and no rule, so Laravel discarded it silently on every upload —
  a project could set the prop, watch the upload succeed, and find every file in
  one undifferentiated pile.

## Where presigned uploads may write (`s3-presigned` only)

`POST /files/generate-presigned-url` accepts an optional `path`, which becomes
the S3 key prefix of the signed PUT. It is an allow-list, not a free string: the
value decides where the caller's signed URL can write, and an S3 key is a
literal string — nothing resolves a `..` away.

The default permits one root, `uploads`. To add more, publish `config/files.php`:

```php
return [
    'upload_prefixes' => ['uploads', 'documents', 'avatars'],
];
```

Anything not on the list is a 422 on `path`. The module's own frontend never
sends this field, so leaving the default alone is the normal case.

## Refusing a file

The module ships no scanner and no quota, because which antivirus a project can
run and how much storage a user gets are not a vendored module's call. What it
ships is the one place each decision lives.

### Scanning

```php
// AppServiceProvider::register()
$this->app->bind(FileScanner::class, ClamAvScanner::class);

class ClamAvScanner implements FileScanner
{
    public function refuse(UploadedFile $file): ?string
    {
        return $this->clam->scan($file->getRealPath())->isInfected()
            ? 'That file was refused.'
            : null;
    }
}
```

Return `null` to allow, or a short reason to refuse. The reason is shown to
whoever uploaded it, so say "this file was refused" — never which signature
matched or which engine ran.

**When it runs differs by storage option, and the difference is real:**

| Option | When | On refusal |
|---|---|---|
| `local` | Before any bytes are written | Nothing was ever stored |
| `s3-presigned` | In `process()`, against the copy pulled down for variants | The object and the row are DELETED |

The presigned path cannot do better. The browser PUTs straight to the bucket, so
the object exists before the app has seen a byte of it — refusing there means
cleaning up rather than preventing. A project that needs the bytes never to land
should scan at the bucket (an S3 event, or a scanning product in front of it)
and treat this seam as the second line.

### Quotas

There has always been a 20 MB per-FILE limit and nothing aggregate, so any
signed-in user could fill the disk one 20 MB file at a time — which on
`s3-presigned` is a bill rather than a disk. Publish `config/files.php`:

```php
return [
    'quota_mb' => 500,     // per uploader; null (the default) means unlimited
];
```

Counted per uploader against `files.created_by_id`, and refused with **413** on
BOTH storage paths. The scanner refuses with 422 instead — the quota rejects the
size, the scanner rejects the content, and a client needs to tell them apart.

**When each path checks.** `local` checks before the write, because the file is
in the request. `s3-presigned` checks twice, and the first one matters most:

| Point | Path | What it catches |
|---|---|---|
| `POST /files/generate-presigned-url` | s3-presigned | The declared `file_size`, before anything is signed and before a File row is reserved. |
| `PUT /files/process/{file}` | s3-presigned | The REAL size once the object has landed. |

`file_size` is required on generate and capped at the same figure the direct
path uses, so both variants refuse the same file. It is also signed into the
PUT as `ContentLength`, which is what stops a caller declaring 1 KB and then
writing a gigabyte with the URL they were handed — server-side validation alone
would only be as good as the client's honesty.

The second check still exists because the first one trusts a number: it deletes
the object it just found to be over quota. That is the honest limit of a
presigned design, the same one the scanner has.

Off by default, because a cap appearing on install would break every project
that never asked for one.
