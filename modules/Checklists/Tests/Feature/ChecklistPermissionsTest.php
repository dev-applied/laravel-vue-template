<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Auth\Access\Response;
use Illuminate\Support\Facades\Gate;
use Illuminate\Testing\TestResponse;
use Modules\Checklists\Models\Checklist;
use Modules\Checklists\Models\ChecklistResponse;
use Modules\Checklists\Models\ChecklistTemplate;
use Modules\Checklists\Support\ChecklistSubjects;
use Modules\Checklists\Tests\Support\SubjectPolicy;

/**
 * Who may read and answer the checklists on a record.
 *
 * The record here is $owner's own User row. SubjectPolicy lets the owner and
 * $viewer view it, and only the owner update it.
 */
beforeEach(function () {
    $this->owner    = User::factory()->create(['email' => 'owner@example.test']);
    $this->viewer   = User::factory()->create(['email' => SubjectPolicy::VIEWER]);
    $this->stranger = User::factory()->create(['email' => 'stranger@example.test']);

    Gate::policy(User::class, SubjectPolicy::class);

    $this->template = ChecklistTemplate::query()->create(['name' => 'Pre-delivery inspection']);
    $this->template->items()->create(['label' => 'Tires', 'position' => 0]);

    $this->checklist = Checklist::instantiate($this->template->fresh('items'), $this->owner);
    $this->line      = $this->checklist->responses->first();
});

function listChecklists(User $user): TestResponse
{
    return test()->actingAs($user)
        ->getJson('/api/v1/checklists?subject_type=user&subject_id='.test()->owner->id);
}

function showChecklist(User $user): TestResponse
{
    return test()->actingAs($user)->getJson('/api/v1/checklists/'.test()->checklist->id);
}

function startChecklist(User $user): TestResponse
{
    return test()->actingAs($user)->postJson('/api/v1/checklists', [
        'template_id'  => test()->template->id,
        'subject_type' => 'user',
        'subject_id'   => test()->owner->id,
    ]);
}

function answerChecklist(User $user): TestResponse
{
    return test()->actingAs($user)->patchJson(
        '/api/v1/checklists/'.test()->checklist->id.'/responses/'.test()->line->id,
        ['status' => 'pass'],
    );
}

function completeChecklist(User $user): TestResponse
{
    return test()->actingAs($user)->postJson('/api/v1/checklists/'.test()->checklist->id.'/complete');
}

test('someone who may only view the record cannot change its checklists', function (string $change) {
    app(ChecklistSubjects::class)->register('user', User::class);
    // Answered, so that completing it would otherwise succeed.
    $this->line->update(['status' => ChecklistResponse::STATUS_FAIL]);

    $change($this->viewer)->assertForbidden();

    expect(Checklist::query()->count())->toBe(1)
        ->and($this->line->fresh()->status)->toBe(ChecklistResponse::STATUS_FAIL)
        ->and($this->checklist->fresh()->status)->toBe(Checklist::STATUS_OPEN);
})->with(['startChecklist', 'answerChecklist', 'completeChecklist']);

test('someone who may only view the record reads its checklists and is told they cannot write', function () {
    app(ChecklistSubjects::class)->register('user', User::class);

    listChecklists($this->viewer)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('canWrite', false);
    showChecklist($this->viewer)->assertOk()->assertJsonPath('canWrite', false);
});

test('someone who cannot view the record cannot read its checklists', function () {
    app(ChecklistSubjects::class)->register('user', User::class);

    listChecklists($this->stranger)->assertForbidden();
    showChecklist($this->stranger)->assertForbidden();
});

test('someone who may update the record starts, answers and completes its checklists', function () {
    app(ChecklistSubjects::class)->register('user', User::class);

    listChecklists($this->owner)->assertOk()->assertJsonPath('canWrite', true);
    showChecklist($this->owner)->assertOk()->assertJsonPath('canWrite', true);

    startChecklist($this->owner)->assertCreated();
    answerChecklist($this->owner)->assertOk();
    completeChecklist($this->owner)->assertOk();
});

test('read: null opens reading to every signed-in user and leaves writing checked', function () {
    app(ChecklistSubjects::class)->register('user', User::class, read: null);

    startChecklist($this->stranger)->assertForbidden();
    answerChecklist($this->stranger)->assertForbidden();
    completeChecklist($this->stranger)->assertForbidden();

    showChecklist($this->stranger)->assertOk();
    listChecklists($this->stranger)->assertOk()->assertJsonPath('canWrite', false);
});

test('write: null opens writing to every signed-in user and leaves reading checked', function () {
    app(ChecklistSubjects::class)->register('user', User::class, write: null);

    listChecklists($this->stranger)->assertForbidden();
    showChecklist($this->stranger)->assertForbidden();

    startChecklist($this->viewer)->assertCreated();
    answerChecklist($this->viewer)->assertOk();
    completeChecklist($this->viewer)->assertOk();
    listChecklists($this->viewer)->assertOk()->assertJsonPath('canWrite', true);
});

test('a project can name its own abilities', function () {
    Gate::define('read-inspections', fn (User $user, User $record) => $user->is($this->stranger));
    Gate::define('carry-out-inspections', fn (User $user, User $record) => $user->is($this->viewer));

    app(ChecklistSubjects::class)->register('user', User::class, read: 'read-inspections', write: 'carry-out-inspections');

    answerChecklist($this->stranger)->assertForbidden();
    listChecklists($this->viewer)->assertForbidden();

    answerChecklist($this->viewer)->assertOk();
    listChecklists($this->stranger)->assertOk()->assertJsonPath('canWrite', false);
});

test('a policy can answer that the record does not exist', function () {
    Gate::define('read-inspections', fn () => Response::denyAsNotFound());

    app(ChecklistSubjects::class)->register('user', User::class, read: 'read-inspections');

    listChecklists($this->viewer)->assertNotFound();
    showChecklist($this->viewer)->assertNotFound();
});

test('a record whose model has no policy is refused', function () {
    // The module's own template model: nothing defines `view` or `update` for it.
    app(ChecklistSubjects::class)->register('template', ChecklistTemplate::class);

    $this->actingAs($this->owner)
        ->getJson('/api/v1/checklists?subject_type=template&subject_id='.$this->template->id)
        ->assertForbidden();
});

test('a checklist whose record is gone cannot be read or changed', function () {
    app(ChecklistSubjects::class)->register('user', User::class, read: null, write: null);

    $this->owner->delete();

    showChecklist($this->viewer)->assertNotFound();
    answerChecklist($this->viewer)->assertNotFound();
    completeChecklist($this->viewer)->assertNotFound();
});

test('a checklist on a model that is no longer registered cannot be read or changed', function () {
    showChecklist($this->owner)->assertNotFound();
    answerChecklist($this->owner)->assertNotFound();
    completeChecklist($this->owner)->assertNotFound();
});
