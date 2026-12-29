<?php

declare(strict_types=1);

namespace App\Http\Resources;

use App\Models\Item;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Item */
class ItemResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id'          => $this->id,
            'name'        => $this->name,
            'description' => $this->description,
            'status'      => $this->status?->value,
            'priority'    => $this->priority,
            // A plain date. As a timestamp it read as UTC midnight, which the
            // list showed as the day before in Central time, and the edit page
            // counted the field's own "YYYY-MM-DD" as an unsaved change.
            'due_date' => $this->due_date?->toDateString(),

            // whenLoaded() lets index lists skip the join cost while detail
            // views (which eager-load) still include the owner.
            'owner_id' => $this->owner_id,
            'owner'    => new AuthUserResource($this->whenLoaded('owner')),

            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),

            // What the signed-in user may do, from ItemPolicy, so the list and
            // the edit page only offer actions that will succeed. Before, a
            // non-owner got Edit, Delete and Save, and every save was a 403.
            'can' => [
                'update' => (bool) $request->user()?->can('update', $this->resource),
                'delete' => (bool) $request->user()?->can('delete', $this->resource),
            ],
        ];
    }
}
