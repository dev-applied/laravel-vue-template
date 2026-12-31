<?php

declare(strict_types=1);

use App\Models\User;
use Modules\Checklists\Models\Checklist;
use Modules\Checklists\Models\ChecklistTemplate;
use Modules\Checklists\Support\ChecklistSubjects;
use Modules\Files\Models\File;

beforeEach(function () {
    $this->user = User::factory()->create();
    app(ChecklistSubjects::class)->register('user', User::class, read: null, write: null);

    $this->template = ChecklistTemplate::query()->create(['name' => 'Site visit']);
    $this->template->items()->create(['label' => 'Photograph the meter', 'requires_evidence' => true, 'position' => 0]);
});

test('attaching a file satisfies the evidence requirement', function () {
    $checklist = Checklist::instantiate($this->template->fresh('items'), $this->user);
    $response  = $checklist->responses->first();

    // Without the Files module there is no files table to check the id against,
    // so any id is accepted. With it, the photo has to be one this user can open.
    $fileId = is_dir(base_path('modules/Files'))
        ? File::factory()->create(['created_by_id' => $this->user->id])->id
        : 4242;

    $this->actingAs($this->user)
        ->patchJson("/api/v1/checklists/{$checklist->id}/responses/{$response->id}", [
            'status'  => 'pass',
            'file_id' => $fileId,
        ])
        ->assertOk();

    expect($checklist->fresh(['responses'])->outstanding())->toBe([])
        ->and($response->fresh()->file_id)->toBe($fileId);

    $this->actingAs($this->user)->postJson("/api/v1/checklists/{$checklist->id}/complete")->assertOk();
});

test('a pass with no file still blocks completion', function () {
    $checklist = Checklist::instantiate($this->template->fresh('items'), $this->user);
    $response  = $checklist->responses->first();

    $this->actingAs($this->user)
        ->patchJson("/api/v1/checklists/{$checklist->id}/responses/{$response->id}", ['status' => 'pass'])
        ->assertOk();

    expect($checklist->fresh(['responses'])->outstanding())->toHaveCount(1);
});
