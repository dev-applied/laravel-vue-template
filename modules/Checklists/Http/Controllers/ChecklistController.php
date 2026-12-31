<?php

declare(strict_types=1);

namespace Modules\Checklists\Http\Controllers;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Modules\Checklists\Http\Requests\AnswerChecklistItemRequest;
use Modules\Checklists\Models\Checklist;
use Modules\Checklists\Models\ChecklistResponse;
use Modules\Checklists\Models\ChecklistTemplate;
use Modules\Checklists\Support\ChecklistPhotoAccess;
use Modules\Checklists\Support\ChecklistSubjects;
use Modules\Files\Models\File;
use Modules\Files\Support\FileAccess;

/**
 * Every action checks the user against the record the checklist is about:
 * reading needs its `read` ability and changing anything needs its `write`
 * ability, as registered in ChecklistSubjects. A refusal is a 403, or whatever
 * the project's policy answers with.
 */
class ChecklistController extends Controller
{
    public function __construct(private readonly ChecklistSubjects $subjects) {}

    /** Checklists against one subject. */
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'subject_type' => ['required', 'string', Rule::in($this->subjects->keys())],
            'subject_id'   => ['required'],
        ]);

        $subject = $this->subjects->resolve($data['subject_type'], $data['subject_id']);
        $this->subjects->read($subject, $request->user())->authorize();

        $checklists = Checklist::query()
            ->where('subject_type', $subject->getMorphClass())
            ->where('subject_id', $subject->getKey())
            ->with('responses')
            ->latest('id')
            ->get();

        return response()->json([
            'data'     => $checklists,
            'canWrite' => $this->subjects->write($subject, $request->user())->allowed(),
        ]);
    }

    public function show(Request $request, Checklist $checklist): JsonResponse
    {
        $subject = $this->subjectOf($checklist);
        $this->subjects->read($subject, $request->user())->authorize();

        return response()->json([
            'data'        => $checklist->load('responses'),
            'outstanding' => $checklist->outstanding(),
            'canWrite'    => $this->subjects->write($subject, $request->user())->allowed(),
        ]);
    }

    /** Start a checklist from a template, against a registered subject. */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'template_id' => ['required', 'integer', 'exists:checklist_templates,id'],
            // Validated against the REGISTRY, so this endpoint cannot be used to
            // look up an arbitrary model by class name.
            'subject_type' => ['required', 'string', Rule::in($this->subjects->keys())],
            'subject_id'   => ['required'],
        ]);

        $subject = $this->subjects->resolve($data['subject_type'], $data['subject_id']);
        $this->subjects->write($subject, $request->user())->authorize();

        $template = ChecklistTemplate::query()->with('items')->findOrFail($data['template_id']);

        abort_unless($template->is_active, 422, 'That checklist template is not active.');

        return response()->json(['data' => Checklist::instantiate($template, $subject)], 201);
    }

    /** Save an answer, a photo, or both. Only the fields sent are changed. */
    public function answer(
        AnswerChecklistItemRequest $request,
        Checklist $checklist,
        ChecklistResponse $response,
    ): JsonResponse {
        $this->subjects->write($this->subjectOf($checklist), $request->user())->authorize();

        abort_unless($response->checklist_id === $checklist->getKey(), 404);

        // A completed checklist is a record. Editing one after sign-off means
        // the signature no longer describes what it signed.
        abort_if($checklist->status === Checklist::STATUS_COMPLETE, 422, 'That checklist is already complete.');

        $response->fill($request->safe()->only(['status', 'note', 'file_id']));

        if ($response->isDirty('file_id') && $response->file_id !== null) {
            $this->assertMayAttach((int) $response->file_id, $request);
        }

        if ($request->has('status')) {
            $response->answered_at = now();
        }

        $response->save();

        return response()->json([
            'data'        => $checklist->fresh(['responses']),
            'outstanding' => $checklist->fresh(['responses'])->outstanding(),
        ]);
    }

    public function complete(Request $request, Checklist $checklist): JsonResponse
    {
        $this->subjects->write($this->subjectOf($checklist), $request->user())->authorize();

        $data = $request->validate(['signed_by' => ['nullable', 'string', 'max:255']]);

        $checklist->load('responses');
        $outstanding = $checklist->outstanding();

        if ($outstanding !== []) {
            // 422 with EVERY reason, not the first. A checklist that reveals one
            // missing item per attempt is the reason people stop using them.
            return response()->json([
                'message'     => 'This checklist is not finished yet.',
                'outstanding' => $outstanding,
            ], 422);
        }

        $checklist->forceFill([
            'status'       => Checklist::STATUS_COMPLETE,
            'completed_at' => now(),
            'signed_by'    => $data['signed_by'] ?? $request->user()?->getAuthIdentifier(),
        ])->save();

        return response()->json(['data' => $checklist->fresh(['responses'])]);
    }

    /** 404 when the record is gone, the same as asking for its checklists by record. */
    private function subjectOf(Checklist $checklist): Model
    {
        return $this->subjects->subjectOf($checklist) ?? abort(404);
    }

    /**
     * Attaching a photo opens it to everyone who may read the checklist (see
     * ChecklistPhotoAccess), so it takes somebody who could open the file
     * anyway. Without this, any file could be read by attaching its id.
     *
     * Without the Files module there is no file to check.
     */
    private function assertMayAttach(int $fileId, Request $request): void
    {
        if (! app()->bound(FileAccess::class)) {
            return;
        }

        $access = app(FileAccess::class);

        // Seeing a photo through one checklist must not allow sharing it on another.
        if ($access instanceof ChecklistPhotoAccess) {
            $access = $access->underlying;
        }

        $file = File::query()->find($fileId);

        if ($file === null || ! $access->canView($file, $request->user())) {
            // One message for both, so ids cannot be probed.
            throw ValidationException::withMessages(['file_id' => 'That photo could not be found. Upload it again.']);
        }
    }
}
