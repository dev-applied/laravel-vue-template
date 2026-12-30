<?php

declare(strict_types=1);

namespace Modules\FormBuilder\Http\Controllers;

use App\Http\Controllers\Controller;
use Illuminate\Contracts\Validation\Validator as ValidatorContract;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Modules\FormBuilder\Models\Form;
use Modules\FormBuilder\Support\SchemaValidator;

/**
 * Authoring. Gated by `manage-forms`.
 */
class FormController extends Controller
{
    public function __construct(private readonly SchemaValidator $validator) {}

    public function index(): JsonResponse
    {
        $forms = Form::query()
            ->withCount('submissions')
            ->latest('id')
            ->vuetifyPaginate();

        return response()->json($forms);
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        $data['slug'] = $this->uniqueSlug($data['name']);

        $form = Form::create($data);

        return response()->json($form, 201);
    }

    public function show(Form $form): JsonResponse
    {
        return response()->json($form->loadCount('submissions'));
    }

    public function update(Request $request, Form $form): JsonResponse
    {
        $form->update($this->validated($request, $form));

        return response()->json($form->fresh());
    }

    public function destroy(Form $form): JsonResponse
    {
        // Submissions cascade. A form with responses is worth a confirm in the
        // UI, which is why the count is on every read.
        $form->delete();

        return response()->json(['message' => 'Form deleted.']);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request, ?Form $form = null): array
    {
        $data = Validator::make($request->all(), [
            'name'        => [$form ? 'sometimes' : 'required', 'string', 'max:255'],
            'description' => ['nullable', 'string', 'max:2000'],
            // `present`, not `required`: an empty list fails `required` with
            // "The schema field is required", and the check below says it in
            // words the author can act on.
            'schema' => [$form ? 'sometimes' : 'present', 'array', 'max:100'],
            // The column holds 255. At 500, a longer message was a 500 error.
            'success_message' => ['nullable', 'string', 'max:255'],
            'is_published'    => ['sometimes', 'boolean'],
            'is_public'       => ['sometimes', 'boolean'],
            'closes_at'       => ['nullable', 'date'],
        ])->after(function (ValidatorContract $validator) use ($request) {
            $schema = $request->input('schema');

            if (! is_array($schema)) {
                return;
            }

            // Checked here rather than left to the renderer: a builder that
            // saves a broken definition produces a form that 500s for the
            // public and works fine for its author. In the same pass as the
            // rules above, so the author hears about everything at once.
            foreach ($this->validator->errors($schema) as $path => $messages) {
                foreach ($messages as $message) {
                    $validator->errors()->add(mb_rtrim("schema.{$path}", '.'), $message);
                }
            }
        })->validate();

        if (isset($data['schema'])) {
            $data['schema'] = $this->validator->normalise($data['schema']);
        }

        return $data;
    }

    private function uniqueSlug(string $name): string
    {
        $base = Str::slug($name) ?: 'form';
        $slug = $base;
        $n    = 2;

        while (Form::where('slug', $slug)->exists()) {
            $slug = $base.'-'.$n++;
        }

        return $slug;
    }
}
