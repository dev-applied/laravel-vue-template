# Checklists

Reusable checklist templates, instantiated against any registered model.

## The shape worth extracting

Two production apps arrived at the same **template / instance** split
independently, and it is the whole reason this is a module rather than a table.

A template is edited over time — somebody adds a step, rewords another, deletes
a third. An instance must **not** change under the person who filled it in, so
`Checklist::instantiate()` **copies** the template's items rather than
referencing them. A checklist signed last month has to keep saying what was
actually checked, which is the entire reason anybody keeps one.

Deleting a template does not delete the inspections done under it: the FK is
`nullOnDelete`, and the instance already carries its own copy of the name and
every line.

## Checklists vs FormBuilder

They are **siblings, not a preset of one another** — decide once and stop
re-deciding:

| | FormBuilder | Checklists |
|---|---|---|
| Filled | once, by whoever the form is for | repeatedly, against a subject |
| Attached to | nothing | any registered model |
| Answers | arbitrary field types | pass / fail / n-a, note, photo |
| Point of it | collect data you do not have | record that something was verified |

If you need "did somebody check X on this vehicle, and can we prove it in a
year", this is the one.

## Registering what can be inspected

```php
app(\Modules\Checklists\Support\ChecklistSubjects::class)
    ->register('vehicle', Vehicle::class);
```

An allow-list, for the same reason Exports and GlobalSearch use one: the
instantiate endpoint takes a subject type off the wire, and without a registry
that is an arbitrary-model-lookup endpoint. **The key travels, never the class
name** — a client sending `App\Models\User` and having it resolved is how an
allow-list turns back into the thing it was meant to replace.

### Who may read and answer

Every checklist follows the record it is about. `register()` takes two
abilities, checked with the Gate against that record, so the record's own policy
decides:

| Argument | Default | Needed to |
|---|---|---|
| `read` | `view` | See the record's checklists and open their photos |
| `write` | `update` | Start, answer and complete them, and add or remove a photo |

The call above therefore checks `view` and `update` on the vehicle. Name other
abilities when inspections have rules of their own:

```php
->register('vehicle', Vehicle::class, read: 'view', write: 'inspect');
```

Pass `null` to skip a check and let every signed-in user through. Inspections
are often done by people who cannot edit the record, such as a technician
checking a vehicle they do not own:

```php
->register('vehicle', Vehicle::class, write: null);
```

- **A model with no policy is refused.** Nothing grants `view` or `update` on
  it, so both answer 403. Write the policy, name an ability you have defined, or
  pass `null`.
- **A refusal is a 403**, the same as this module's template routes. A policy
  that returns `Response::denyAsNotFound()` makes it a 404.
- **A checklist whose record is gone is a 404**, and so is one whose model is no
  longer registered.
- **`write` does not include `read`.** The reply to an answer contains the
  checklist, so do not open `write` wider than you want the answers seen.
- **Register a model once.** A stored checklist records the model and not the
  key, so a second key for the same model would use the first one's abilities.

`GET /checklists` and `GET /checklists/{c}` return `canWrite`. `AppChecklistPanel`
reads it, and without it lists the checklists with their answers and photos and
no controls. Its `readonly` prop does the same for somebody who may write.

## Endpoints

| Method | Path | Notes |
|---|---|---|
| `GET` | `/api/v1/checklist-templates` | Active templates and their items |
| `POST` | `/api/v1/checklist-templates` | Gated on `manage-checklist-templates` |
| `POST` | `/api/v1/checklist-templates/{t}/archive` | Archive, never delete |
| `GET` | `/api/v1/checklists?subject_type=&subject_id=` | Instances against one subject. Needs `read` |
| `GET` | `/api/v1/checklists/{c}` | One instance and what is still outstanding. Needs `read` |
| `POST` | `/api/v1/checklists` | Start one from a template. Needs `write` |
| `PATCH` | `/api/v1/checklists/{c}/responses/{r}` | Save an answer, a photo, or both. Needs `write` |
| `POST` | `/api/v1/checklists/{c}/complete` | Sign it off. Needs `write` |

Editing templates has **its own gate**, `manage-checklist-templates`, which falls
closed. Who may change what gets inspected is a different question from who
carries out the inspection, and answering it with "any signed-in user" is how a
compliance checklist stops meaning anything.

## Rules that are rules

- **`pending` is not an answer** a caller may set. It is the absence of one, and
  accepting it would quietly un-answer a line somebody had already signed off.
- **A completed checklist cannot be edited.** It is a record; editing after
  sign-off means the signature no longer describes what it signed.
- **Completion reports every reason at once**, not the first. A checklist that
  reveals one missing item per attempt is the reason people stop using them.
- **Evidence is demanded of the ANSWER, not the item.** A step marked
  not-applicable cannot have a photo of itself, and demanding one is how a
  checklist becomes unfinishable.
- **An optional item left pending does not block completion.** That is what
  optional means.

## Photo evidence (`evidence=files`)

An item can set `requires_evidence`, and a `pass` on it then needs a `file_id`.

The panel saves a photo as soon as its upload finishes, whether or not the line
is answered yet. `PATCH` therefore accepts `file_id` without a `status`, and
changes only the fields it is sent. `file_id: null` takes the photo off.

**Whoever may read a checklist may open its photos.** The Files module on its own
opens a file only for the person who uploaded it. `ChecklistPhotoAccess` wraps
the project's `FileAccess` and adds that one case:

- It covers a file only while it is attached to an answer the user may read.
  Removing the photo, or deleting the checklist, ends it. A signed link that was
  already handed out works until it expires.
- The project's own `FileAccess` still decides every other file and every delete.
- Attaching a photo shares it, so the person attaching it must be able to open
  it under the project's own rule. Uploading it themselves counts. Anything else
  is a 422, with the same message as a file that does not exist.

Showing photos needs Files 0.2.0 or later.

`file_id` is **not** a foreign key to the Files module's table. Checklists
installs without Files, and a constraint on a table that may not exist is a
migration that fails on half the projects that want this module. The frontend
component reaches for `AppFileUpload` through `import.meta.glob` and says so
plainly when Files is absent.

## Options

| Option | Default | Effect |
|---|---|---|
| `evidence` | `files` | `none` drops the evidence component and its test |

## Tests

`ChecklistPermissionsTest.php`: the default abilities, both opt-outs, named
abilities, a model with no policy, and a record that is gone.
`ChecklistPhotosTest.php`: a photo saving on its own, who can open it and when
that ends, and which files may be attached; skipped without the Files module.
`ChecklistsTest.php` — the copy surviving a template edit and a template
deletion, every completion rule above, the subject allow-list refusing a class
name, an archived template refusing to start, and the template gate falling
closed. `ChecklistEvidenceTest.php` — a file satisfying the requirement, and a
pass without one still blocking.

## Upgrading from 0.1.0

Checklists used to be open to every signed-in user. After the update, somebody
who cannot `view` the record gets a 403 for its checklists, and somebody who
cannot `update` it can no longer answer them.

- Check that each registered model has a policy with `view` and `update`.
- Where people fill in checklists on records they cannot edit, pass
  `write: null` or name another ability.
- Run the migration. It adds an index for looking up a photo's checklists.
- Drop a `readonly` binding on `AppChecklistPanel` that repeats the record's own
  permission. The panel asks the server.
