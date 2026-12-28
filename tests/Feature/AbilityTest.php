<?php

declare(strict_types=1);

use App\Models\Item;
use App\Models\User;
use Illuminate\Support\Facades\Gate;

test('unauthenticated requests are rejected', function () {
    $this->getJson('/api/v1/abilities')->assertUnauthorized();
});

test('lists each defined gate with whether the signed-in user passes it', function () {
    // The side menu hides a module screen whose gate this says no to, instead
    // of offering a page that opens onto a 403.
    Gate::define('qa-open', fn (User $user) => true);
    Gate::define('qa-closed', fn (User $user) => false);
    // Needs a model, so it cannot be answered here and is left out.
    Gate::define('qa-needs-item', fn (User $user, Item $item) => true);

    $abilities = $this->actingAs(User::factory()->create())
        ->getJson('/api/v1/abilities')
        ->assertOk()
        ->json('abilities');

    expect($abilities)
        ->toHaveKey('qa-open', true)
        ->toHaveKey('qa-closed', false)
        ->not->toHaveKey('qa-needs-item');
});

test('a gate the project never defined is absent, matching the server denying it', function () {
    $abilities = $this->actingAs(User::factory()->create())->getJson('/api/v1/abilities')->json('abilities');

    expect($abilities)->not->toHaveKey('qa-never-defined');
});
