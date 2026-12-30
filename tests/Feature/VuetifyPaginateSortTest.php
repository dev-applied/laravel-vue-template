<?php

declare(strict_types=1);

use App\Models\Item;
use App\Models\User;

/**
 * Every list endpoint sets its own default order (usually newest first) before
 * vuetifyPaginate() applies the column a person clicked. Appended after that
 * default, the clicked column only broke ties between equal ids, so the header
 * arrow flipped and the rows never moved. Items is the endpoint under test;
 * the fix is in the mixin, so it covers every endpoint that calls it.
 */
beforeEach(function () {
    $token      = User::factory()->create()->createToken('test')->plainTextToken;
    $this->auth = ['Authorization' => "Bearer {$token}"];

    // Created in an order that is neither alphabetical nor reverse alphabetical,
    // so newest first cannot pass for either direction by accident.
    foreach (['Bravo', 'Delta', 'Alpha', 'Charlie'] as $name) {
        Item::factory()->create(['name' => $name]);
    }
});

function sorted_names(array $auth, string $key, string $order): array
{
    return test()->getJson('/api/v1/items?'.http_build_query(['sortBy' => [['key' => $key, 'order' => $order]]]), $auth)
        ->assertOk()
        ->json('data.*.name');
}

test('a clicked column sorts the list ascending', function () {
    expect(sorted_names($this->auth, 'name', 'asc'))->toBe(['Alpha', 'Bravo', 'Charlie', 'Delta']);
});

test('a clicked column sorts the list descending', function () {
    expect(sorted_names($this->auth, 'name', 'desc'))->toBe(['Delta', 'Charlie', 'Bravo', 'Alpha']);
});

test('the endpoint default order still breaks ties', function () {
    Item::query()->update(['priority' => 1]);

    // Equal priorities everywhere, so the endpoint's newest-first order decides.
    expect(sorted_names($this->auth, 'priority', 'asc'))->toBe(['Charlie', 'Alpha', 'Delta', 'Bravo']);
});

test('with no sort the endpoint default order applies', function () {
    expect($this->getJson('/api/v1/items', $this->auth)->json('data.*.name'))
        ->toBe(['Charlie', 'Alpha', 'Delta', 'Bravo']);
});

test('an unknown sort column is ignored rather than breaking the default order', function () {
    expect(sorted_names($this->auth, 'not_a_column', 'asc'))->toBe(['Charlie', 'Alpha', 'Delta', 'Bravo']);
});
