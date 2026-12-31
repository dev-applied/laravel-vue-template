<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Modules\Checklists\Models\Checklist;
use Modules\Checklists\Models\ChecklistResponse;
use Modules\Checklists\Models\ChecklistTemplate;
use Modules\Checklists\Support\ChecklistSubjects;
use Modules\Checklists\Tests\Support\SubjectPolicy;
use Modules\Files\Models\File;

/**
 * Photos on answers, with the Files module installed.
 *
 * $admin owns the record and its checklist. $staff may view the record and not
 * update it. $stranger may do neither. The Files module's shipped rule opens a
 * file only for whoever uploaded it.
 */
beforeEach(function () {
    if (! is_dir(base_path('modules/Files'))) {
        $this->markTestSkipped('The Files module is not installed in this build.');
    }

    Storage::fake(config('filesystems.default'));

    $this->admin    = User::factory()->create();
    $this->staff    = User::factory()->create(['email' => SubjectPolicy::VIEWER]);
    $this->stranger = User::factory()->create();

    Gate::policy(User::class, SubjectPolicy::class);
    app(ChecklistSubjects::class)->register('user', User::class);

    $template = ChecklistTemplate::query()->create(['name' => 'Site visit']);
    $template->items()->create(['label' => 'Photograph the meter', 'requires_evidence' => true, 'position' => 0]);

    $this->checklist = Checklist::instantiate($template->fresh('items'), $this->admin);
    $this->line      = $this->checklist->responses->first();
    $this->photo     = File::factory()->create(['created_by_id' => $this->admin->id]);
});

/** @param  array<string, mixed>  $answer */
function saveAnswer(User $user, array $answer): TestResponse
{
    return test()->actingAs($user)->patchJson(
        '/api/v1/checklists/'.test()->checklist->id.'/responses/'.test()->line->id,
        $answer,
    );
}

function openFile(User $user, File $file): TestResponse
{
    return test()->actingAs($user)->getJson("/api/v1/files/meta/{$file->id}");
}

test('an uploaded photo saves to its answer before the line is answered', function () {
    $fileId = $this->actingAs($this->admin)
        ->postJson('/api/v1/files', ['file' => UploadedFile::fake()->create('meter.txt', 1, 'text/plain')])
        ->assertOk()
        ->json('file.id');

    saveAnswer($this->admin, ['file_id' => $fileId])->assertOk();

    // Read back the way the page does after a reload.
    $this->actingAs($this->admin)
        ->getJson("/api/v1/checklists?subject_type=user&subject_id={$this->admin->id}")
        ->assertJsonPath('data.0.responses.0.file_id', $fileId);

    // A photo is not an answer.
    expect($this->line->fresh())
        ->status->toBe(ChecklistResponse::STATUS_PENDING)
        ->answered_at->toBeNull();
});

test('saving a photo and saving an answer leave each other alone', function () {
    saveAnswer($this->admin, ['status' => 'fail', 'note' => 'Glass is cracked'])->assertOk();
    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();

    expect($this->line->fresh())
        ->status->toBe('fail')
        ->note->toBe('Glass is cracked')
        ->file_id->toBe($this->photo->id);

    saveAnswer($this->admin, ['status' => 'pass'])->assertOk();

    expect($this->line->fresh())->status->toBe('pass')->file_id->toBe($this->photo->id);
});

test('a photo cannot be added by someone who may not update the record', function () {
    $own = File::factory()->create(['created_by_id' => $this->staff->id]);

    saveAnswer($this->staff, ['status' => 'pass', 'file_id' => $own->id])->assertForbidden();
    saveAnswer($this->staff, ['file_id' => $own->id])->assertForbidden();

    expect($this->line->fresh()->file_id)->toBeNull();
});

test('whoever may read a checklist can open its photo', function () {
    openFile($this->staff, $this->photo)->assertNotFound();

    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();

    openFile($this->staff, $this->photo)->assertOk();
});

test('a photo on a checklist somebody may not read stays closed to them', function () {
    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();

    openFile($this->stranger, $this->photo)->assertNotFound();
    // The same request, on the same photo, by somebody who may read it.
    openFile($this->staff, $this->photo)->assertOk();
});

test('a file that is not on a checklist keeps the rule it had', function () {
    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();
    $other = File::factory()->create(['created_by_id' => $this->admin->id]);

    openFile($this->staff, $other)->assertNotFound();
    openFile($this->admin, $other)->assertOk();
    openFile($this->staff, $this->photo)->assertOk();
});

test('removing the photo or deleting the checklist closes it again', function () {
    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();
    openFile($this->staff, $this->photo)->assertOk();

    saveAnswer($this->admin, ['file_id' => null])->assertOk();
    openFile($this->staff, $this->photo)->assertNotFound();

    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();
    openFile($this->staff, $this->photo)->assertOk();

    $this->checklist->delete();
    openFile($this->staff, $this->photo)->assertNotFound();
});

test('a file the user cannot open cannot be attached', function () {
    // Attaching shares the file with everyone who may read the checklist, so
    // without this any file could be read by attaching its id.
    $private = File::factory()->create(['created_by_id' => $this->stranger->id]);

    $refused = saveAnswer($this->admin, ['file_id' => $private->id])
        ->assertUnprocessable()
        ->assertJsonValidationErrors('file_id');

    // A missing file gets the same answer, so ids cannot be probed.
    expect(saveAnswer($this->admin, ['file_id' => $private->id + 1000])->assertUnprocessable()->json())
        ->toBe($refused->json())
        ->and($this->line->fresh()->file_id)->toBeNull();

    openFile($this->admin, $private)->assertNotFound();
});

test('opening a photo through one checklist does not allow attaching it to another', function () {
    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();

    $own      = Checklist::instantiate(ChecklistTemplate::query()->with('items')->sole(), $this->staff);
    $ownLine  = $own->responses->first();
    $endpoint = "/api/v1/checklists/{$own->id}/responses/{$ownLine->id}";

    openFile($this->staff, $this->photo)->assertOk();
    $this->actingAs($this->staff)->patchJson($endpoint, ['file_id' => $this->photo->id])->assertUnprocessable();

    expect($ownLine->fresh()->file_id)->toBeNull();
});

test('reading a photo does not allow deleting it', function () {
    saveAnswer($this->admin, ['file_id' => $this->photo->id])->assertOk();
    openFile($this->staff, $this->photo)->assertOk();

    $this->actingAs($this->staff)->deleteJson("/api/v1/files/{$this->photo->id}")->assertNotFound();
    expect($this->photo->fresh())->not->toBeNull();

    $this->actingAs($this->admin)->deleteJson("/api/v1/files/{$this->photo->id}")->assertNoContent();
});
