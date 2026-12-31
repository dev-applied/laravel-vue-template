# FormBuilder

Forms a non-developer can define, rendered through the kernel's own field
components and validated server-side from the same definition.

Client-editable forms recur — intake, applications, surveys — and are usually
hardcoded, so every wording change is a deploy.

## What it gives you

| Piece | What it does |
|---|---|
| `forms` + `form_submissions` | Definitions and responses. |
| `SchemaValidator` | Refuses a broken definition before it reaches the public. |
| `FieldType` | The closed list of types and the rules each one implies. |
| `AppRenderedForm` | Renders a form anywhere. Registered globally. |
| `FormsPage` | Every form, with its status and response count. Publish, open, edit, delete. |
| `FormEditPage` | Create or edit a form: name, description, fields, closing date, who can open it. A live preview sits beside it. |
| `FormResponsesPage` | What people sent, newest first, a column per field. |

## Install

```sh
php artisan module:add FormBuilder
php artisan migrate
```

No options, no composer dependencies.

```php
Gate::define('manage-forms', fn ($user) => $user->isAdmin());
```

## Use it

```vue
<AppRenderedForm slug="volunteer-intake" @submitted="thanks" />
```

or point people at `/forms/volunteer-intake`, which needs no account when the
form is marked public.

A definition is a list of fields:

```json
[
  {"key": "full_name", "label": "Full name", "type": "text", "required": true},
  {"key": "email", "label": "Email", "type": "email", "required": true},
  {"key": "size", "label": "T-shirt size", "type": "select",
   "options": [{"value": "s", "label": "Small"}, {"value": "l", "label": "Large"}]},
  {"key": "agreed", "label": "I agree to the terms", "type": "checkbox", "required": true}
]
```

Types: `text`, `textarea`, `email`, `number`, `date`, `select`, `multiselect`,
`radio`, `checkbox`. Every field may also have `help`. `text`, `textarea` and
`email` draw a `placeholder`. A required `checkbox` has to be ticked. `number`
takes `min`, `max` and `decimals` (0, 1 or 2). Without `decimals` the page takes
two and the server any number, which is how forms saved before the setting
existed go on working. The editor gives a new number field 0. A limit may have
no more decimal places than the answers.

A choice's `value` may be text, a number, or true and false. Its type is kept.

People build this at `/admin/forms/new`. The JSON is what the API stores and
what a seeder writes.

## Design decisions worth knowing

**The schema is snapshotted onto every submission.** Editing a form afterwards
must not rewrite the meaning of answers already collected. Without the
snapshot, relabelling "Full name" to "Legal name for the contract" makes
everyone who already answered appear to have answered the new question — the
worst failure mode a form builder has.

**Validation is built from the server's copy of the schema.** The client never
tells the server what the form contained; a client-supplied schema would let
anyone drop the `required` off a field or invent one.

**Only declared keys are stored.** Anything else the client sent is discarded.
A submissions export is read by people, and unexpected keys are how junk gets
in front of them.

**A typed number is never changed.** The page does not use the kernel's
`AppNumberInput`, which drops whatever does not fit: 1.5 went out as 15 where
only whole numbers are taken. The box keeps what was typed, the error says what
to do about it, and the form is not sent until it is put right.

**An answer error is an instruction, not a sentence about the question.** The
question is right above it and can be long. `FieldType::messagesFor()` has the
words for every rule. Number problems are also found in the page, by
`utils/formNumbers.ts`, in the same words.

**A choice field only accepts its declared choices.** Without that the dropdown
is a free-text field and the options are a suggestion.

**A broken definition is refused at save time.** A builder that lets someone
save a choice field with no options, or an unknown type, produces a form that
fails for the public and works fine for its author — the worst place to find
out. Unknown types are rejected rather than skipped: skipping renders nothing,
which means a required field nobody can see and a form that can never be
submitted.

**A missing key is generated; a duplicate key is rejected.** Two different
situations. A builder UI deriving keys from labels produces "email" twice the
moment someone adds a second "Email" field, so generated keys deduplicate —
and they are seeded with every explicit key first, so a generated one can never
collide with one the author wrote, even a later one. But an author who wrote
`key: email` twice meant something, and silently renaming one would break it.

**Every problem is reported on what it is about.** `SchemaValidator::errors()`
keys each one by path, and the API returns it as a normal validation error:
`schema.2.options.0.label` is the first choice of the third field. The form
page checks nothing in the browser, so one Save shows everything that is wrong,
each message under its own input. `problems()` is the same list without paths.

**A saved key or stored value never follows its label.** The page sends both
back as they were loaded. A key re-made from an edited label would put new
answers in a different column from the old ones.

**A response reads in the words it was answered in.** `labelled()` returns
`display` beside `value`: "Small" rather than `s`, taken from the snapshot, so
renaming a choice later does not change what people said. On the responses page
a question reworded since shows "Asked as". The table has a column for as many
questions as fit, in form order, and says how many it shows. Opening a response
lists every answer, with those to removed fields under a heading of their own,
which the row links to.

**Signed in means the `sanctum` guard.** The render and submit routes sit
outside `auth:sanctum`, so they ask for that guard by name. `$request->user()`
there reads the `web` guard, which never sees a bearer token.

**A form that will not open says why, except when it is a draft.** Always a 404,
with a `reason`: `missing`, `closed` (with `closedAt`) or `sign_in`. A draft
answers exactly as an address with no form, because whether one exists at a
guessable slug is not public information. A members-only form does tell a
signed-out visitor to sign in, so someone who already has its address learns
that it exists. That was weighed and accepted: without it, people sent a real
link had no way to know what to do.

**A generated key starts with a letter, and an older one that does not still
saves.** "1st choice" becomes `field_1st_choice`. Forms saved before that hold
`1st_choice`, which is accepted as it is: a renamed key would put new answers in
another column than the old ones.

**The render endpoint sends a projection, not the model.** A draft's internal
fields and its author are nobody else's business.

**Public submission is throttled.** It is an open write endpoint.

## Frontend

- `AppRenderedForm` — registered globally. Props: `slug`, `showTitle`. Emits
  `loaded` (with the form) and `submitted`. Shows the success message once sent,
  and why when the form cannot be opened, with a Sign in button where that helps.
- `AppFormBody`: what a form looks like. The real form and the preview are both
  drawn by it.
- `AppFormField` — one field, rendered with the kernel's field components, so a
  builder-made form looks and validates like every hand-built form in the app
  rather than being a second, worse set of inputs. Field names are
  `answers.<key>`, the way the server names their errors.
- `useForm(slug)`: `form`, `fields`, `answers`, `errors`, `failure`, `loading`,
  `submitting`, `submitted`, `message`, `load()`, `setAnswer()`, `submit()`.
- `utils/formSchema.ts`: the editor's rows, and the way to and from the stored
  definition. Pure functions.
- Routes: `ROUTES.FORM_FILL` → `/forms/:slug` (no auth pipeline — a public form
  has to work signed out). Behind sign-in: `ROUTES.FORMS` → `/admin/forms`,
  `ROUTES.FORM_CREATE` → `/admin/forms/new`, `ROUTES.FORM_EDIT` →
  `/admin/forms/:id/edit`, `ROUTES.FORM_RESPONSES` → `/admin/forms/:id/responses`.
