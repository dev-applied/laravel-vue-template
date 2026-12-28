<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Http\Requests\StoreItemRequest;
use App\Http\Requests\UpdateItemRequest;
use App\Http\Resources\ItemResource;
use App\Models\Item;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Canonical thin controller — delegates validation to FormRequests, response
 * shape to ItemResource, and query filtering to the model's scopeFilter().
 * Every new resource on this stack should look like this.
 *
 * Per-record authorization is delegated to App\Policies\ItemPolicy via
 * `authorizeResource()`, which inserts the matching policy check
 * (viewAny/view/create/update/delete) before each action runs.
 */
class ItemController extends Controller
{
    public function __construct()
    {
        $this->authorizeResource(Item::class, 'item');
    }

    public function index(Request $request): JsonResponse
    {
        // Explicit whitelist — never forward `$request->all()` into scopeFilter
        // since other query params (`page`, `sortBy`, etc.) share that namespace.
        // Eager-load owner so the list view's owner column doesn't N+1.
        $items = Item::query()
            ->with('owner')
            ->filter($request->only(['status', 'owner_id', 'search']))
            ->latest('id')
            ->vuetifyPaginate();

        // ->additional() preserves the vuetifyPaginate envelope while wrapping
        // each row in ItemResource — frontend keeps its pagination contract.
        $items->setCollection(
            $items->getCollection()->map(fn (Item $item) => new ItemResource($item))->collect()
        );

        return response()->json($items);
    }

    public function show(Item $item): ItemResource
    {
        $item->load('owner');

        return new ItemResource($item);
    }

    public function store(StoreItemRequest $request): ItemResource
    {
        // ItemPolicy lets only the owner edit or delete, so an item saved with
        // no owner could never be edited by anyone. An empty Owner means the
        // person creating it.
        $data = $request->validated();
        $data['owner_id'] ??= $request->user()->id;

        $item = Item::create($data);
        $item->load('owner');

        return new ItemResource($item);
    }

    public function update(UpdateItemRequest $request, Item $item): ItemResource
    {
        // Clearing Owner keeps the current owner. Saving it empty would lock
        // everyone out of the item, including the person who just saved it.
        $data = $request->validated();

        if (array_key_exists('owner_id', $data) && $data['owner_id'] === null) {
            unset($data['owner_id']);
        }

        $item->update($data);
        $item->load('owner');

        return new ItemResource($item);
    }

    public function destroy(Item $item): JsonResponse
    {
        $item->delete();

        return response()->json(null, 204);
    }
}
