<?php

declare(strict_types=1);

namespace Modules\FormBuilder\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Modules\FormBuilder\Models\Form;
use Modules\FormBuilder\Models\FormSubmission;
use Modules\FormBuilder\Support\FieldType;

/**
 * Filling a form in and reading what came back.
 */
class FormSubmissionController extends Controller
{
    /**
     * The public read: what to render. Never the whole model — a draft's
     * internal notes and its author are nobody else's business.
     */
    public function show(Request $request, string $slug): JsonResponse
    {
        $form = $this->openForm($slug, $request);

        return response()->json([
            'name'           => $form->name,
            'slug'           => $form->slug,
            'description'    => $form->description,
            'schema'         => $form->fields(),
            'successMessage' => $form->success_message,
        ]);
    }

    public function store(Request $request, string $slug): JsonResponse
    {
        $form = $this->openForm($slug, $request);

        $fields = $form->fields();

        // Rules are built from the SERVER's copy of the schema. Trusting a
        // schema sent by the client would let anyone drop the `required` off a
        // field, or invent one.
        $rules      = [];
        $messages   = [];
        $attributes = [];

        foreach ($fields as $field) {
            $key = $field['key'];

            $rules['answers.'.$key]                = FieldType::rulesFor($field);
            $messages['answers.'.$key.'.required'] = ($field['label'] ?? $key).' is required.';
            $messages['answers.'.$key.'.accepted'] = 'Tick “'.($field['label'] ?? $key).'” to continue.';
            $messages['answers.'.$key.'.decimal']  = ($field['label'] ?? $key).match ($field['decimals'] ?? null) {
                0       => ' must be a whole number.',
                1       => ' can have 1 decimal place at most.',
                default => ' can have 2 decimal places at most.',
            };
            // Every other message names the field too, and "answers.age_years"
            // means nothing to the person filling it in.
            $attributes['answers.'.$key] = $field['label'] ?? $key;
        }

        $validated = Validator::make($request->all(), $rules, $messages, $attributes)->validate();

        // Only declared keys are kept. Anything else the client sent is
        // discarded rather than stored — a submissions export is read by
        // people, and unexpected keys are how junk gets in front of them.
        $answers = [];

        foreach ($fields as $field) {
            $key           = $field['key'];
            $answers[$key] = $validated['answers'][$key] ?? null;
        }

        $submission = FormSubmission::create([
            'form_id' => $form->getKey(),
            'user_id' => $this->visitor($request)?->getKey(),
            'answers' => $answers,
            // Frozen at submit time. Editing the form afterwards must not
            // rewrite the meaning of answers already collected.
            'schema_snapshot' => $fields,
            'ip_address'      => $request->ip(),
        ]);

        return response()->json([
            'message' => $form->success_message ?: 'Thanks — your response has been recorded.',
            'id'      => $submission->getKey(),
        ], 201);
    }

    /**
     * Reading responses. Gated by `manage-forms`.
     */
    public function index(Form $form): JsonResponse
    {
        $submissions = $form->submissions()
            ->with('user')
            ->latest()
            ->latest('id')
            ->vuetifyPaginate();

        $submissions->setCollection(
            $submissions->getCollection()->map(fn (FormSubmission $s) => [
                'id'        => $s->id,
                'answers'   => $s->labelled(),
                'user'      => $s->user?->only(['id', 'email']),
                'createdAt' => $s->created_at?->toIso8601String(),
            ])->collect()
        );

        return response()->json($submissions);
    }

    /**
     * Whoever is signed in, if anyone. These routes sit outside `auth:sanctum`
     * because a public form has to work signed out, and there `$request->user()`
     * asks the default `web` guard, which never sees a bearer token. Everyone
     * signed in to the app read as a guest: a non-public form was a 404 to all
     * of them, and no response recorded who sent it.
     */
    private function visitor(Request $request): ?Authenticatable
    {
        return $request->user('sanctum');
    }

    private function openForm(string $slug, Request $request): Form
    {
        $form = Form::query()->where('slug', $slug)->first();

        // A draft answers exactly as a wrong address does: whether one exists
        // at a guessable slug is nobody's business.
        if ($form === null || ! $form->is_published) {
            throw $this->unavailable('missing', 'There is no form at this address.');
        }

        // Before the closing date, so a signed-out visitor learns only that a
        // members-only form exists. Telling them that much is deliberate:
        // someone who was sent the link has to know to sign in.
        if (! $form->is_public && $this->visitor($request) === null) {
            throw $this->unavailable('sign_in', 'Sign in to open this form.');
        }

        if (! $form->isOpen()) {
            // As an instant. The page writes the date in the visitor's own zone.
            throw $this->unavailable('closed', 'This form has closed.', [
                'closedAt' => $form->closes_at?->toIso8601String(),
            ]);
        }

        return $form;
    }

    /**
     * Always a 404. `reason` tells the page which case it is.
     *
     * @param  array<string, mixed>  $extra
     */
    private function unavailable(string $reason, string $message, array $extra = []): HttpResponseException
    {
        return new HttpResponseException(response()->json(['message' => $message, 'reason' => $reason, ...$extra], 404));
    }
}
