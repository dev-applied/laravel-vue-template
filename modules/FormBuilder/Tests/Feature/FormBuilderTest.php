<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Support\Arr;
use Illuminate\Support\Facades\Gate;
use Laravel\Sanctum\NewAccessToken;
use Modules\FormBuilder\Models\Form;
use Modules\FormBuilder\Models\FormSubmission;
use Modules\FormBuilder\Support\SchemaValidator;

beforeEach(function () {
    $this->user = User::factory()->create();
    Gate::define('manage-forms', fn () => true);
});

test('a form is created with a slug', function () {
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Volunteer Intake',
            'schema' => [['key' => 'full_name', 'label' => 'Full name', 'type' => 'text', 'required' => true]],
        ])
        ->assertCreated()
        ->assertJsonPath('slug', 'volunteer-intake');
});

test('two forms with the same name get distinct slugs', function () {
    Form::factory()->create(['name' => 'Intake', 'slug' => 'intake']);

    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Intake',
            'schema' => [['key' => 'a', 'label' => 'A', 'type' => 'text']],
        ])
        ->assertCreated()
        ->assertJsonPath('slug', 'intake-2');
});

test('a schema with no fields is refused', function () {
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Empty', 'schema' => []])
        ->assertStatus(422);
});

test('an unknown field type is refused', function () {
    // The renderer has no component for it, so it would render nothing — a
    // required field nobody can see and a form that can never be submitted.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Bad',
            'schema' => [['key' => 'x', 'label' => 'X', 'type' => 'hologram']],
        ])
        ->assertStatus(422);
});

test('a choice field with no options is refused', function () {
    // A required dropdown with nothing in it can never be satisfied, and the
    // form looks fine.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Bad',
            'schema' => [['key' => 'x', 'label' => 'Pick', 'type' => 'select', 'options' => []]],
        ])
        ->assertStatus(422);
});

test('a duplicate key is refused', function () {
    // One answer would silently overwrite the other.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Bad',
            'schema' => [
                ['key' => 'email', 'label' => 'Email', 'type' => 'email'],
                ['key' => 'email', 'label' => 'Work email', 'type' => 'email'],
            ],
        ])
        ->assertStatus(422);
});

test('a generated key never collides with an explicit one', function () {
    // Even when the explicit one comes later in the list.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Mixed',
            'schema' => [
                ['label' => 'Email', 'type' => 'email'],
                ['key' => 'email', 'label' => 'Work email', 'type' => 'email'],
            ],
        ])
        ->assertCreated();

    $keys = array_column(Form::latest('id')->first()->schema, 'key');

    expect($keys)->toBe(['email_2', 'email']);
});

test('missing keys are generated from labels and deduplicated', function () {
    // A builder UI generating keys from labels produces "email" twice the
    // moment someone adds a second "Email" field.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Generated',
            'schema' => [
                ['label' => 'Email', 'type' => 'email'],
                ['label' => 'Email', 'type' => 'email'],
            ],
        ])
        ->assertCreated();

    $keys = array_column(Form::latest('id')->first()->schema, 'key');

    expect($keys)->toBe(['email', 'email_2']);
});

test('a published public form renders without an account', function () {
    $form = Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->getJson('/api/v1/forms/intake/render')
        ->assertOk()
        ->assertJsonPath('name', $form->name)
        ->assertJsonCount(2, 'schema');
});

test('the render payload does not expose the whole model', function () {
    // A draft's internal fields and its author are nobody else's business.
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $response = $this->getJson('/api/v1/forms/intake/render')->assertOk();

    expect($response->json())->not->toHaveKey('created_by')
        ->and($response->json())->not->toHaveKey('is_published');
});

test('an unpublished form is a 404, not a 403', function () {
    // Whether a draft exists at a guessable slug is not public information.
    Form::factory()->draft()->publicForm()->create(['slug' => 'secret']);

    $this->getJson('/api/v1/forms/secret/render')->assertNotFound();
});

test('a closed form stops accepting submissions', function () {
    Form::factory()->publicForm()->closed()->create(['slug' => 'late']);

    $this->postJson('/api/v1/forms/late/submit', ['answers' => []])->assertNotFound();
});

test('a non-public form requires signing in', function () {
    Form::factory()->create(['slug' => 'internal']);

    // 404, not 401. See the enumeration test below for why.
    $this->getJson('/api/v1/forms/internal/render')->assertNotFound();

    $this->actingAs($this->user)->getJson('/api/v1/forms/internal/render')->assertOk();
});

test('a draft answers exactly as an address with no form does', function () {
    // Whether a draft exists at a guessable slug is still nobody's business,
    // down to the body, or that becomes the oracle instead of the status.
    Form::factory()->draft()->publicForm()->create(['slug' => 'secret']);

    $draft  = $this->getJson('/api/v1/forms/secret/render')->assertNotFound();
    $absent = $this->getJson('/api/v1/forms/no-such-form-at-all/render')->assertNotFound();

    expect($draft->json())->toBe($absent->json())
        ->and($draft->json())->toBe(['message' => 'There is no form at this address.', 'reason' => 'missing']);
});

test('a closed form says so and when it closed', function () {
    $form = Form::factory()->publicForm()->closed()->create(['slug' => 'late']);

    foreach ([$this->getJson('/api/v1/forms/late/render'), $this->postJson('/api/v1/forms/late/submit', ['answers' => []])] as $response) {
        $response->assertNotFound()->assertExactJson([
            'message'  => 'This form has closed.',
            'reason'   => 'closed',
            'closedAt' => $form->closes_at->toIso8601String(),
        ]);
    }
});

test('a members-only form asks a signed-out visitor to sign in', function () {
    // Also when it has closed: whoever is not signed in learns that the form
    // exists and nothing more about it.
    Form::factory()->create(['slug' => 'internal']);
    Form::factory()->closed()->create(['slug' => 'internal-closed']);

    foreach (['internal', 'internal-closed'] as $slug) {
        $this->getJson("/api/v1/forms/{$slug}/render")
            ->assertNotFound()
            ->assertExactJson(['message' => 'Sign in to open this form.', 'reason' => 'sign_in']);
    }
});

test('a token that is deleted, expired or malformed does not open a members-only form', function (Closure $break) {
    Form::factory()->create(['slug' => 'internal']);
    $token   = $this->user->createToken('test');
    $answers = ['answers' => ['full_name' => 'Jane', 'email' => 'jane@example.com']];

    // The token works first, so a refusal below is about what happened to it.
    $this->withToken($token->plainTextToken)->getJson('/api/v1/forms/internal/render')->assertOk();
    app('auth')->forgetGuards();

    $broken = $break($token);

    $this->withToken($broken)->getJson('/api/v1/forms/internal/render')->assertNotFound()->assertJsonPath('reason', 'sign_in');
    $this->withToken($broken)->postJson('/api/v1/forms/internal/submit', $answers)->assertNotFound()->assertJsonPath('reason', 'sign_in');

    expect(FormSubmission::count())->toBe(0);
})->with([
    'deleted' => [function (NewAccessToken $token) {
        $token->accessToken->delete();

        return $token->plainTextToken;
    }],
    'expired' => [function (NewAccessToken $token) {
        $token->accessToken->forceFill(['expires_at' => now()->subMinute()])->save();

        return $token->plainTextToken;
    }],
    'malformed'      => [fn (NewAccessToken $token) => 'not-a-token'],
    'another secret' => [fn (NewAccessToken $token) => $token->accessToken->getKey().'|'.str_repeat('a', 48)],
]);

test('a valid submission is stored', function () {
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', [
        'answers' => ['full_name' => 'Jane Doe', 'email' => 'jane@example.com'],
    ])->assertCreated();

    expect(FormSubmission::count())->toBe(1)
        ->and(FormSubmission::first()->answers['full_name'])->toBe('Jane Doe');
});

test('a required field is enforced from the server copy of the schema', function () {
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', ['answers' => ['email' => 'jane@example.com']])
        ->assertStatus(422)
        ->assertJsonValidationErrors('answers.full_name');
});

test('a client-supplied schema is ignored', function () {
    // Trusting one would let anyone drop the `required` off a field, or invent
    // a field that was never on the form.
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', [
        'schema'  => [['key' => 'whatever', 'label' => 'Whatever', 'type' => 'text']],
        'answers' => ['whatever' => 'x'],
    ])->assertStatus(422)
        ->assertJsonValidationErrors('answers.full_name');
});

test('undeclared answers are discarded, not stored', function () {
    // A submissions export is read by people; unexpected keys are how junk
    // gets in front of them.
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', [
        'answers' => ['full_name' => 'Jane', 'email' => 'jane@example.com', 'injected' => '<script>'],
    ])->assertCreated();

    expect(FormSubmission::first()->answers)->not->toHaveKey('injected');
});

test('a field type is validated', function () {
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', [
        'answers' => ['full_name' => 'Jane', 'email' => 'not-an-email'],
    ])->assertStatus(422)->assertJsonValidationErrors('answers.email');
});

test('a choice field only accepts its declared choices', function () {
    // Without this the dropdown is a free-text field and the options are a
    // suggestion.
    Form::factory()->publicForm()->create([
        'slug'   => 'pick',
        'schema' => [[
            'key'     => 'size', 'label' => 'Size', 'type' => 'select', 'required' => true,
            'options' => [['value' => 's', 'label' => 'Small'], ['value' => 'l', 'label' => 'Large']],
        ]],
    ]);

    $this->postJson('/api/v1/forms/pick/submit', ['answers' => ['size' => 'xxl']])
        ->assertStatus(422);

    $this->postJson('/api/v1/forms/pick/submit', ['answers' => ['size' => 'l']])
        ->assertCreated();
});

test('the schema is snapshotted at submit time', function () {
    // Editing a form afterwards must not rewrite the meaning of answers
    // already collected — the worst failure mode a form builder has.
    $form = Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', [
        'answers' => ['full_name' => 'Jane', 'email' => 'jane@example.com'],
    ])->assertCreated();

    $this->actingAs($this->user)->putJson("/api/v1/forms/{$form->id}", [
        'schema' => [['key' => 'full_name', 'label' => 'Legal name for the contract', 'type' => 'text']],
    ])->assertOk();

    $labelled = FormSubmission::first()->labelled();

    expect($labelled[0]['label'])->toBe('Full name')
        ->and($labelled[0]['value'])->toBe('Jane');
});

test('a signed-in submission records who sent it', function () {
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->actingAs($this->user)->postJson('/api/v1/forms/intake/submit', [
        'answers' => ['full_name' => 'Jane', 'email' => 'jane@example.com'],
    ])->assertCreated();

    expect(FormSubmission::first()->user_id)->toBe($this->user->id);
});

test('an anonymous submission is allowed on a public form', function () {
    Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', [
        'answers' => ['full_name' => 'Jane', 'email' => 'jane@example.com'],
    ])->assertCreated();

    expect(FormSubmission::first()->user_id)->toBeNull();
});

test('submissions come back labelled', function () {
    $form = Form::factory()->publicForm()->create(['slug' => 'intake']);

    $this->postJson('/api/v1/forms/intake/submit', [
        'answers' => ['full_name' => 'Jane', 'email' => 'jane@example.com'],
    ]);

    $this->actingAs($this->user)
        ->getJson("/api/v1/forms/{$form->id}/submissions")
        ->assertOk()
        ->assertJsonPath('data.0.answers.0.label', 'Full name')
        ->assertJsonPath('data.0.answers.0.value', 'Jane');
});

test('reading submissions is gated', function () {
    Gate::define('manage-forms', fn () => false);
    $form = Form::factory()->create();

    $this->actingAs($this->user)->getJson("/api/v1/forms/{$form->id}/submissions")->assertForbidden();
});

test('authoring is gated', function () {
    Gate::define('manage-forms', fn () => false);

    $this->actingAs($this->user)->getJson('/api/v1/forms')->assertForbidden();
    $this->actingAs($this->user)->postJson('/api/v1/forms', [])->assertForbidden();
});

test('deleting a form takes its submissions', function () {
    $form = Form::factory()->publicForm()->create(['slug' => 'intake']);
    $this->postJson('/api/v1/forms/intake/submit', ['answers' => ['full_name' => 'J', 'email' => 'j@e.com']]);

    $this->actingAs($this->user)->deleteJson("/api/v1/forms/{$form->id}")->assertOk();

    expect(FormSubmission::count())->toBe(0);
});

test('a checkbox answer stays a boolean', function () {
    Form::factory()->publicForm()->create([
        'slug'   => 'consent',
        'schema' => [['key' => 'agreed', 'label' => 'I agree', 'type' => 'checkbox', 'required' => true]],
    ]);

    $this->postJson('/api/v1/forms/consent/submit', ['answers' => ['agreed' => true]])
        ->assertCreated();

    expect(FormSubmission::first()->answers['agreed'])->toBeTrue();
});

test('an unanswered optional field is stored as null', function () {
    Form::factory()->publicForm()->create([
        'slug'   => 'optional',
        'schema' => [
            ['key' => 'a', 'label' => 'A', 'type' => 'text', 'required' => true],
            ['key' => 'b', 'label' => 'B', 'type' => 'text'],
        ],
    ]);

    $this->postJson('/api/v1/forms/optional/submit', ['answers' => ['a' => 'x']])->assertCreated();

    expect(FormSubmission::first()->answers)->toHaveKey('b')
        ->and(FormSubmission::first()->answers['b'])->toBeNull();
});

/**
 * A real bearer token, not actingAs(). The app signs in with tokens, and
 * actingAs() sets the default guard's user, so it passes even when the
 * endpoint reads a guard no signed-in browser ever fills.
 */
function formBuilderToken(User $user): string
{
    return $user->createToken('test')->plainTextToken;
}

test('someone signed in with a token can open and submit a non-public form', function () {
    Form::factory()->create(['slug' => 'internal']);
    $token = formBuilderToken($this->user);

    $this->withToken($token)->getJson('/api/v1/forms/internal/render')->assertOk();

    $this->withToken($token)->postJson('/api/v1/forms/internal/submit', [
        'answers' => ['full_name' => 'Jane', 'email' => 'jane@example.com'],
    ])->assertCreated();

    expect(FormSubmission::first()->user_id)->toBe($this->user->id);
});

test('schema problems are reported on the field they belong to', function () {
    // The form page puts each message under the input it is about. One joined
    // message with no field names could only be shown as a toast.
    $response = $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Broken',
            'schema' => [
                ['label' => 'Fine', 'type' => 'text'],
                ['label' => '', 'type' => 'text'],
                ['label' => 'Pick', 'type' => 'select', 'options' => []],
                ['label' => 'Pick', 'type' => 'radio', 'options' => [['value' => 'a', 'label' => 'A'], ['value' => 'b', 'label' => '']]],
                ['key'   => 'Bad Key', 'label' => 'Key', 'type' => 'text'],
                ['label' => 'Type', 'type' => 'hologram'],
            ],
        ])
        ->assertStatus(422);

    expect(array_keys($response->json('errors')))->toEqualCanonicalizing([
        'schema.1.label', 'schema.2.options', 'schema.3.options.1.label', 'schema.4.key', 'schema.5.type',
    ]);
});

test('a missing name and a broken field are reported together', function () {
    // Otherwise the author fixes one, saves again, and only then hears about
    // the other.
    $response = $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => '', 'schema' => [['label' => '', 'type' => 'text']]])
        ->assertStatus(422);

    expect(array_keys($response->json('errors')))->toEqualCanonicalizing(['name', 'schema.0.label']);
});

test('a form with no fields says so in words the author can act on', function () {
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Empty', 'schema' => []])
        ->assertStatus(422)
        ->assertJsonPath('errors.schema.0', 'A form needs at least one field.');

    $form = Form::factory()->create();

    $this->actingAs($this->user)
        ->putJson("/api/v1/forms/{$form->id}", ['schema' => []])
        ->assertStatus(422)
        ->assertJsonPath('errors.schema.0', 'A form needs at least one field.');
});

test('a reused key is reported on the second field that uses it', function () {
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Bad',
            'schema' => [
                ['key' => 'email', 'label' => 'Email', 'type' => 'email'],
                ['key' => 'email', 'label' => 'Work email', 'type' => 'email'],
            ],
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors('schema.1.key')
        ->assertJsonMissingValidationErrors('schema.0.key');
});

test('two choices that store the same value are refused', function () {
    // Picking the second one would come back as the first.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Bad',
            'schema' => [['label' => 'Pick', 'type' => 'select', 'options' => [
                ['value' => 'a', 'label' => 'First'], ['value' => 'a', 'label' => 'Second'],
            ]]],
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors('schema.0.options.1.value');
});

test('a number field whose minimum is above its maximum is refused', function () {
    // No number satisfies both, so the form could never be submitted, and it
    // looks fine to its author.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'   => 'Bad',
            'schema' => [['label' => 'Age', 'type' => 'number', 'min' => 10, 'max' => 5]],
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors('schema.0.max');
});

test('a success message longer than its column is refused, not a server error', function () {
    // The rule allowed 500 characters and the column holds 255.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', [
            'name'            => 'Long',
            'schema'          => [['label' => 'A', 'type' => 'text']],
            'success_message' => str_repeat('a', 256),
        ])
        ->assertStatus(422)
        ->assertJsonValidationErrors('success_message');
});

test('every field type and property survives a save', function () {
    $schema = [
        ['key' => 'full_name', 'label' => 'Full name', 'type' => 'text', 'required' => true, 'help' => 'As on your ID', 'placeholder' => 'Jane Doe'],
        ['key' => 'about', 'label' => 'About', 'type' => 'textarea', 'required' => false],
        ['key' => 'email', 'label' => 'Email', 'type' => 'email', 'required' => true],
        ['key' => 'age', 'label' => 'Age', 'type' => 'number', 'required' => false, 'min' => 0, 'max' => 99],
        ['key' => 'start', 'label' => 'Start', 'type' => 'date', 'required' => false],
        ['key' => 'size', 'label' => 'Size', 'type' => 'select', 'required' => false, 'options' => [['value' => 's', 'label' => 'Small']]],
        ['key' => 'days', 'label' => 'Days', 'type' => 'multiselect', 'required' => false, 'options' => [['value' => 'mon', 'label' => 'Monday']]],
        ['key' => 'shift', 'label' => 'Shift', 'type' => 'radio', 'required' => false, 'options' => [['value' => 'am', 'label' => 'Morning']]],
        ['key' => 'agree', 'label' => 'I agree', 'type' => 'checkbox', 'required' => true],
    ];

    $id = $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'All types', 'schema' => $schema])
        ->assertCreated()
        ->json('id');

    expect($this->actingAs($this->user)->getJson("/api/v1/forms/{$id}")->assertOk()->json('schema'))->toEqual($schema);
});

test('a choice whose value contains a comma can still be picked', function () {
    // The values were joined with commas into one rule, so "yes, weekly" was
    // read as two choices and neither matched.
    Form::factory()->publicForm()->create([
        'slug'   => 'pick',
        'schema' => [[
            'key'     => 'often', 'label' => 'How often', 'type' => 'radio', 'required' => true,
            'options' => [['value' => 'yes, weekly', 'label' => 'Yes, weekly'], ['value' => 'no', 'label' => 'No']],
        ]],
    ]);

    $this->postJson('/api/v1/forms/pick/submit', ['answers' => ['often' => 'yes, weekly']])->assertCreated();
});

test('a pick-several field only accepts its declared choices', function () {
    Form::factory()->publicForm()->create([
        'slug'   => 'days',
        'schema' => [[
            'key'     => 'days', 'label' => 'Days', 'type' => 'multiselect',
            'options' => [['value' => 'mon', 'label' => 'Monday'], ['value' => 'tue', 'label' => 'Tuesday']],
        ]],
    ]);

    $this->postJson('/api/v1/forms/days/submit', ['answers' => ['days' => ['mon', 'someday']]])
        ->assertStatus(422)
        ->assertJsonValidationErrors('answers.days');

    $this->postJson('/api/v1/forms/days/submit', ['answers' => ['days' => ['mon', 'tue']]])->assertCreated();
});

test('a required checkbox has to be checked', function () {
    // "I agree to the terms", required, was accepted unchecked: an unchecked box
    // sends false, and false counts as an answer.
    Form::factory()->publicForm()->create([
        'slug'   => 'consent',
        'schema' => [['key' => 'agreed', 'label' => 'I agree', 'type' => 'checkbox', 'required' => true]],
    ]);

    $this->postJson('/api/v1/forms/consent/submit', ['answers' => ['agreed' => false]])
        ->assertStatus(422)
        ->assertJsonPath('errors', ['answers.agreed' => ['Check this box to continue.']]);
});

test('an optional checkbox can be left unchecked', function () {
    Form::factory()->publicForm()->create([
        'slug'   => 'news',
        'schema' => [['key' => 'news', 'label' => 'Send me news', 'type' => 'checkbox']],
    ]);

    $this->postJson('/api/v1/forms/news/submit', ['answers' => ['news' => false]])->assertCreated();

    expect(FormSubmission::first()->answers['news'])->toBeFalse();
});

test('an answer problem is a short instruction', function (array $field, mixed $answer, string $message) {
    Form::factory()->publicForm()->create([
        'slug'   => 'ask',
        'schema' => [['key' => 'how_many', 'label' => 'How many years have you volunteered before this?', ...$field]],
    ]);

    $errors = $this->postJson('/api/v1/forms/ask/submit', ['answers' => ['how_many' => $answer]])
        ->assertStatus(422)
        ->json('errors');

    // One each: "abc" is not also a number under 12.
    expect($errors)->toBe(['answers.how_many' => [$message]])
        ->and(FormSubmission::count())->toBe(0);
})->with(function () {
    $options = [['value' => 'a', 'label' => 'A'], ['value' => 'b', 'label' => 'B']];
    $needed  = ['required' => true];

    return [
        'text left empty'         => [['type' => 'text', ...$needed], null, 'This question is required.'],
        'long text left empty'    => [['type' => 'textarea', ...$needed], '', 'This question is required.'],
        'email left empty'        => [['type' => 'email', ...$needed], null, 'This question is required.'],
        'number left empty'       => [['type' => 'number', 'min' => 1, ...$needed], null, 'This question is required.'],
        'date left empty'         => [['type' => 'date', ...$needed], null, 'This question is required.'],
        'dropdown left empty'     => [['type' => 'select', 'options' => $options, ...$needed], null, 'Choose an option.'],
        'radio left empty'        => [['type' => 'radio', 'options' => $options, ...$needed], null, 'Choose an option.'],
        'pick several left empty' => [['type' => 'multiselect', 'options' => $options, ...$needed], [], 'Choose at least one option.'],
        'box left unchecked'      => [['type' => 'checkbox', ...$needed], false, 'Check this box to continue.'],

        'not an email'         => [['type' => 'email'], 'jane', 'Enter an email address, like name@example.com.'],
        'not a date'           => [['type' => 'date'], 'someday', 'Enter a date.'],
        'not a number'         => [['type' => 'number', 'min' => 5, 'max' => 12, 'decimals' => 0], 'abc', 'Enter a number.'],
        'outside a range'      => [['type' => 'number', 'min' => 1, 'max' => 12], 42, 'Enter a number from 1 to 12.'],
        'under a minimum'      => [['type' => 'number', 'min' => 0.5], 0, 'Enter a number of 0.5 or more.'],
        'over a maximum'       => [['type' => 'number', 'max' => 12], 13, 'Enter a number of 12 or less.'],
        'text too long'        => [['type' => 'text'], str_repeat('a', 1001), 'Use 1000 characters at most.'],
        'long text too long'   => [['type' => 'textarea'], str_repeat('a', 10001), 'Use 10000 characters at most.'],
        'not text'             => [['type' => 'text'], ['a'], 'Enter text.'],
        'not a choice'         => [['type' => 'select', 'options' => $options], 'c', 'Choose from the list.'],
        'not a list'           => [['type' => 'multiselect', 'options' => $options], 'a', 'Choose from the list.'],
        'not a checked box'    => [['type' => 'checkbox'], 'maybe', 'Check the box or leave it empty.'],
        'half a guest'         => [['type' => 'number', 'min' => 2, 'decimals' => 0], 1.5, 'Whole numbers only.'],
        'half a guest as text' => [['type' => 'number', 'decimals' => 0], '1.5', 'Whole numbers only.'],
    ];
});

test('the standard thank-you has no dash in it', function () {
    Form::factory()->publicForm()->create(['slug' => 'intake', 'success_message' => null]);

    $this->postJson('/api/v1/forms/intake/submit', ['answers' => ['full_name' => 'Jane', 'email' => 'jane@example.test']])
        ->assertCreated()
        ->assertJsonPath('message', 'Thanks. Your response has been recorded.');
});

test('responses read back in words, from the questions as they were asked', function () {
    $form = Form::factory()->publicForm()->create([
        'slug'   => 'words',
        'schema' => [
            ['key' => 'size', 'label' => 'Size', 'type' => 'select', 'options' => [['value' => 's', 'label' => 'Small'], ['value' => 'l', 'label' => 'Large']]],
            ['key' => 'days', 'label' => 'Days', 'type' => 'multiselect', 'options' => [['value' => 'mon', 'label' => 'Monday'], ['value' => 'tue', 'label' => 'Tuesday']]],
            ['key' => 'agree', 'label' => 'Agree', 'type' => 'checkbox'],
            ['key' => 'start', 'label' => 'Start', 'type' => 'date'],
            ['key' => 'age', 'label' => 'Age', 'type' => 'number'],
            ['key' => 'note', 'label' => 'Note', 'type' => 'text'],
        ],
    ]);

    $this->postJson('/api/v1/forms/words/submit', ['answers' => [
        'size' => 's', 'days' => ['mon', 'tue'], 'agree' => false, 'start' => '2027-01-15', 'age' => 0,
    ]])->assertCreated();

    // The choice is renamed afterward. This answer was "Small" when given.
    $form->update(['schema' => [
        ['key' => 'size', 'label' => 'Size', 'type' => 'select', 'options' => [['value' => 's', 'label' => 'Tiny']]],
    ]]);

    $answers = $this->actingAs($this->user)
        ->getJson("/api/v1/forms/{$form->id}/submissions")
        ->assertOk()
        ->json('data.0.answers');

    expect(array_column($answers, 'display', 'key'))->toBe([
        'size'  => 'Small', 'days' => 'Monday, Tuesday', 'agree' => 'No',
        'start' => 'Jan 15, 2027', 'age' => '0', 'note' => null,
    ])->and(array_column($answers, 'type', 'key')['days'])->toBe('multiselect')
        // The stored value is still there for anything that computes with it.
        ->and($answers[0]['value'])->toBe('s');
});

test('an old pick-several answer that is not a declared choice still reads back', function () {
    // Until its choices were checked, a pick-several field stored any list at
    // all. One such row must not take the whole responses page down.
    $form = Form::factory()->create();
    FormSubmission::create([
        'form_id'         => $form->id,
        'answers'         => ['days' => ['mon', 'someday', ['nested']]],
        'schema_snapshot' => [['key' => 'days', 'label' => 'Days', 'type' => 'multiselect', 'options' => [['value' => 'mon', 'label' => 'Monday']]]],
    ]);

    $this->actingAs($this->user)
        ->getJson("/api/v1/forms/{$form->id}/submissions")
        ->assertOk()
        ->assertJsonPath('data.0.answers.0.display', 'Monday, someday, ["nested"]');
});

test('responses come newest first', function () {
    $form = Form::factory()->publicForm()->create(['slug' => 'intake']);

    foreach (['First', 'Second'] as $name) {
        $this->postJson('/api/v1/forms/intake/submit', [
            'answers' => ['full_name' => $name, 'email' => 'a@example.com'],
        ])->assertCreated();
    }

    $this->actingAs($this->user)
        ->getJson("/api/v1/forms/{$form->id}/submissions")
        ->assertJsonPath('data.0.answers.0.value', 'Second');
});

test('one form is read through the same gate as the list', function () {
    // The edit and responses pages ask for the form first and show the lock
    // on a 403.
    Gate::define('manage-forms', fn () => false);
    $form = Form::factory()->create();

    $this->actingAs($this->user)->getJson("/api/v1/forms/{$form->id}")->assertForbidden();
    $this->actingAs($this->user)->putJson("/api/v1/forms/{$form->id}", ['name' => 'X'])->assertForbidden();
});

test('a field saves again from the edit page whatever its label starts with', function (string $label, string $key) {
    $id = $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Digits', 'schema' => [['label' => $label, 'type' => 'text', 'required' => false]]])
        ->assertCreated()
        ->json('id');

    $form = $this->getJson("/api/v1/forms/{$id}")->assertOk()->json();
    expect($form['schema'][0]['key'])->toBe($key);

    // What the edit page sends back when nothing was changed.
    $payload = Arr::only($form, ['name', 'description', 'success_message', 'is_published', 'is_public', 'closes_at', 'schema']);

    $this->putJson("/api/v1/forms/{$id}", $payload)->assertOk()->assertJsonPath('schema.0.key', $key);
})->with([
    ['1st choice', 'field_1st_choice'],
    ['2027 budget', 'field_2027_budget'],
    ['#1 priority', 'field_1_priority'],
    ['2027', 'field_2027'],
    ['***', 'field'],
    ['Full name', 'full_name'],
]);

test('a form already stored with a key that starts with a digit can still be edited', function () {
    // Forms saved before generated keys were prefixed. Their key has to stay as
    // it is, or new answers would land in another column than the old ones.
    $schema = [['key' => '1st_choice', 'label' => '1st choice', 'type' => 'text', 'required' => false]];
    $form   = Form::factory()->create(['schema' => $schema]);

    $this->actingAs($this->user)
        ->putJson("/api/v1/forms/{$form->id}", ['name' => 'Renamed', 'schema' => $schema])
        ->assertOk()
        ->assertJsonPath('schema', $schema);
});

test('a choice can be picked whatever characters its value holds', function (string $type) {
    // A backslash at the end of one value also swallowed the next choice.
    $values = ['C:\\', 'after it', '5" pipe', "O'Brien, Jr.", '\\"both\\"'];

    Form::factory()->publicForm()->create([
        'slug'   => 'pick',
        'schema' => [[
            'key'     => 'pick', 'label' => 'Pick', 'type' => $type, 'required' => true,
            'options' => array_map(fn (string $value) => ['value' => $value, 'label' => $value], $values),
        ]],
    ]);

    $answers = $type === 'multiselect' ? [...array_map(fn (string $value) => [$value], $values), $values] : $values;

    foreach ($answers as $answer) {
        $this->postJson('/api/v1/forms/pick/submit', ['answers' => ['pick' => $answer]])->assertCreated();
        expect(FormSubmission::latest('id')->first()->answers['pick'])->toBe($answer);
    }

    $undeclared = $type === 'multiselect' ? ['C:'] : 'C:';
    $this->postJson('/api/v1/forms/pick/submit', ['answers' => ['pick' => $undeclared]])->assertStatus(422);
})->with(['select', 'radio', 'multiselect']);

test('a choice that stores a number or true or false can be sent', function (string $type, array $values) {
    // The API and seeders store these. The page sends the value back with its
    // type, and "must be a string" refused every one of them.
    $form = Form::factory()->publicForm()->create([
        'slug'   => 'typed',
        'schema' => [[
            'key'     => 'pick', 'label' => 'Pick', 'type' => $type, 'required' => true,
            'options' => array_map(fn (mixed $value) => ['value' => $value, 'label' => 'Label '.json_encode($value)], $values),
        ]],
    ]);

    foreach ($values as $value) {
        $this->postJson('/api/v1/forms/typed/submit', ['answers' => ['pick' => $type === 'multiselect' ? [$value] : $value]])
            ->assertCreated();

        $this->actingAs($this->user)
            ->getJson("/api/v1/forms/{$form->id}/submissions")
            ->assertJsonPath('data.0.answers.0.display', 'Label '.json_encode($value));
    }

    // Letting go of `string` must not let anything else in.
    foreach ([99, 'other', ['nested' => ['x']], [[1]]] as $undeclared) {
        $this->postJson('/api/v1/forms/typed/submit', ['answers' => ['pick' => $undeclared]])->assertStatus(422);
    }

    // The same definition saves through the API, false included.
    $this->actingAs($this->user)
        ->putJson("/api/v1/forms/{$form->id}", ['schema' => $form->schema])
        ->assertOk()
        ->assertJsonPath('schema.0.options.0.value', $values[0]);
})->with(['select', 'radio', 'multiselect'])->with([
    'numbers'  => [[5, 0, 2.5, 2.7]],
    'booleans' => [[false, true]],
]);

test('a key or type that is not text is refused, not a server error', function (string $property, mixed $value, string $message) {
    $schema = [[...['key' => 'a', 'label' => 'A', 'type' => 'text'], $property => $value]];
    $form   = Form::factory()->create();

    $this->actingAs($this->user);

    foreach ([
        $this->postJson('/api/v1/forms', ['name' => 'Bad', 'schema' => $schema]),
        $this->putJson("/api/v1/forms/{$form->id}", ['schema' => $schema]),
    ] as $response) {
        $response->assertStatus(422)->assertExactJson([
            'message' => $message,
            'errors'  => ["schema.0.{$property}" => [$message]],
        ]);
    }
})->with([
    'key, a list'     => ['key', ['a'], 'Field 1 needs a key of lowercase letters, digits and underscores.'],
    'key, an object'  => ['key', ['a' => 'b'], 'Field 1 needs a key of lowercase letters, digits and underscores.'],
    'type, a list'    => ['type', ['text'], 'Field 1 has an unknown type [array].'],
    'type, an object' => ['type', ['a' => 'b'], 'Field 1 has an unknown type [array].'],
]);

test('help text and an example answer have to be text', function (string $property, string $name, mixed $value) {
    // The page draws both by treating them as text, and threw on anything
    // else, on the public form too.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Bad', 'schema' => [['label' => 'A', 'type' => 'text', $property => $value]]])
        ->assertStatus(422)
        ->assertJsonPath('errors', ["schema.0.{$property}" => ["The {$name} of field 1 must be text."]]);
})->with([['help', 'help text'], ['placeholder', 'example answer']])->with([
    'a number' => [5],
    'a list'   => [['a']],
    'true'     => [true],
]);

test('a choice label sent as a number is stored as text', function () {
    // The editor trims labels, so a number there broke the edit page.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Ages', 'schema' => [
            ['label' => 'Age', 'type' => 'select', 'options' => [['value' => 18, 'label' => 18]]],
        ]])
        ->assertCreated()
        ->assertJsonPath('schema.0.options', [['value' => 18, 'label' => '18']]);
});

test('choices sent on a field that has none are not kept', function () {
    // Nothing checks them there, and the edit page reads them when it opens.
    $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Odd', 'schema' => [['label' => 'A', 'type' => 'text', 'options' => 'abc']]])
        ->assertCreated()
        ->assertJsonMissingPath('schema.0.options');
});

test('a key with a line break at the end is not the same key without it', function () {
    // Straight at the validator: the API trims strings before they get here.
    expect(app(SchemaValidator::class)->errors([
        ['key' => 'name', 'label' => 'A', 'type' => 'text'],
        ['key' => "name\n", 'label' => 'B', 'type' => 'text'],
    ]))->toHaveKey('1.key');
});

test('a long name still gets a slug that fits', function (string $name) {
    $this->actingAs($this->user);

    foreach (range(1, 3) as $_) {
        $slug = $this->postJson('/api/v1/forms', ['name' => $name, 'schema' => [['label' => 'A', 'type' => 'text']]])
            ->assertCreated()
            ->json('slug');

        expect(mb_strlen($slug))->toBeLessThanOrEqual(255)
            ->and($slug)->toMatch('/^[a-z0-9]+(-[a-z0-9]+)*$/');
    }

    expect(Form::distinct()->count('slug'))->toBe(3);
})->with([
    '@ becomes "at"'     => [str_repeat('@', 100)],
    'one letter to two'  => [str_repeat('ß', 255)],
    'exactly the column' => [str_repeat('a', 255)],
]);

test('a closing date the column cannot hold is refused, not a server error', function (string $date, int $status) {
    $response = $this->actingAs($this->user)->postJson('/api/v1/forms', [
        'name'      => 'Dates',
        'schema'    => [['label' => 'A', 'type' => 'text']],
        'closes_at' => $date,
    ])->assertStatus($status);

    if ($status === 422) {
        $response->assertJsonValidationErrors('closes_at');
    }
})->with([
    'the last day that fits'   => ['2038-01-18T23:59:59.999Z', 201],
    'one day later'            => ['2038-01-20T05:59:59.999Z', 422],
    'far in the future'        => ['2100-01-01T05:59:59.999Z', 422],
    'before the column starts' => ['1960-05-01T05:59:59.999Z', 422],
]);

test('responses are ordered by when they were sent', function () {
    // Imported or backdated rows get the newest ids.
    $form = Form::factory()->create();
    $send = fn (string $name, string $at) => tap(new FormSubmission([
        'form_id' => $form->id, 'answers' => ['full_name' => $name], 'schema_snapshot' => $form->schema,
    ]), fn (FormSubmission $s) => $s->forceFill(['created_at' => $at])->save());

    $send('today', '2027-03-02 10:00:00');
    $send('same second, sent after', '2027-03-02 10:00:00');
    $send('last week', '2027-02-23 10:00:00');

    $rows = $this->actingAs($this->user)->getJson("/api/v1/forms/{$form->id}/submissions")->assertOk()->json('data');

    expect(array_map(fn (array $row) => $row['answers'][0]['value'], $rows))
        ->toBe(['same second, sent after', 'today', 'last week']);
});

test('a number field takes the decimal places it is set to', function (?int $decimals, array $accepted, array $refused, ?string $message) {
    Form::factory()->publicForm()->create([
        'slug'   => 'hours',
        'schema' => [array_filter([
            'key' => 'hours', 'label' => 'Hours', 'type' => 'number', 'decimals' => $decimals,
        ], fn (mixed $value) => $value !== null)],
    ]);

    foreach ($accepted as $answer) {
        $this->postJson('/api/v1/forms/hours/submit', ['answers' => ['hours' => $answer]])->assertCreated();
        expect(FormSubmission::latest('id')->first()->answers['hours'])->toEqual($answer);
    }

    foreach ($refused as $answer) {
        $this->postJson('/api/v1/forms/hours/submit', ['answers' => ['hours' => $answer]])
            ->assertStatus(422)
            ->assertJsonPath('errors', ['answers.hours' => [$message]]);
    }
})->with([
    // Saved before the setting existed. It must go on taking what it took.
    'not set, an older form' => [null, [42, 1.25, 1.255], [], null],
    'none'                   => [0, [42, -3], [1.5], 'Whole numbers only.'],
    'one'                    => [1, [42, 1.5], [1.25], 'Use 1 decimal place at most.'],
    'two'                    => [2, [42, 1.5, 1.25], [1.255], 'Use 2 decimal places at most.'],
]);

test('the decimal places of a number field are 0, 1 or 2', function (mixed $decimals, int $status) {
    $response = $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Hours', 'schema' => [['label' => 'Hours', 'type' => 'number', 'decimals' => $decimals]]])
        ->assertStatus($status);

    $status === 201
        ? $response->assertJsonPath('schema.0.decimals', $decimals)
        : $response->assertJsonPath('errors', ['schema.0.decimals' => ['The decimal places of field 1 must be 0, 1 or 2.']]);
})->with([[0, 201], [1, 201], [2, 201], [3, 422], [-1, 422], ['two', 422], [[1], 422]]);

test('a limit has to be an answer the field would take', function (array $field, array $errors) {
    // The editor sends what was typed. 1.5 used to be rounded on its way out.
    $response = $this->actingAs($this->user)
        ->postJson('/api/v1/forms', ['name' => 'Hours', 'schema' => [['label' => 'Hours', 'type' => 'number', ...$field]]]);

    $errors === []
        ? $response->assertCreated()
        : $response->assertStatus(422)->assertJsonPath('errors', $errors);
})->with([
    'half, in whole numbers' => [['min' => 1.5, 'decimals' => 0], ['schema.0.min' => ['The minimum of field 1 must be a whole number.']]],
    'one place too many'     => [['max' => 4.25, 'decimals' => 1], ['schema.0.max' => ['The maximum of field 1 can have 1 decimal place at most.']]],
    'three places'           => [['max' => 4.255, 'decimals' => 2], ['schema.0.max' => ['The maximum of field 1 can have 2 decimal places at most.']]],
    'words'                  => [['min' => 'two', 'decimals' => 0], ['schema.0.min' => ['The minimum of field 1 must be a number.']]],
    'whole'                  => [['min' => 1, 'max' => 12, 'decimals' => 0], []],
    'fits'                   => [['min' => 0.5, 'max' => 4.25, 'decimals' => 2], []],
    'an older form'          => [['min' => 0.125], []],
]);

test('a number field saved without the setting does not gain one', function () {
    $schema = [['key' => 'hours', 'label' => 'Hours', 'type' => 'number', 'required' => false]];
    $form   = Form::factory()->create(['schema' => $schema]);

    $this->actingAs($this->user)
        ->putJson("/api/v1/forms/{$form->id}", ['schema' => $schema])
        ->assertOk()
        ->assertJsonPath('schema', $schema);
});
