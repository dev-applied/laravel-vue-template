<?php

declare(strict_types=1);

namespace Modules\Favorites\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Modules\Favorites\Support\FavoritableRegistry;

/**
 * @mixin \Modules\Favorites\Models\Favorite
 */
class FavoriteResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        $target = $this->whenLoaded('favoritable');

        // A record the user can no longer view reads as unavailable, like a
        // deleted one: the list leaked its label and offered a star that
        // answered 404 when clicked. Same ability the toggle checks.
        if (is_object($target) && ! $this->viewable($request, $target)) {
            $target = null;
        }

        return [
            'id' => $this->id,
            // The registry alias, never the class name. Leaking
            // App\Models\Article tells a caller the app's namespace layout, and
            // it is the alias they have to send back anyway.
            'type'        => app(FavoritableRegistry::class)->aliasForType($this->favoritable_type),
            'favoritedAt' => $this->created_at,

            // A favourite outlives a hard-deleted target, so this is nullable
            // by design rather than by accident. The list renders those as
            // "no longer available" instead of failing on the whole page.
            'record' => $this->when(
                $this->relationLoaded('favoritable'),
                fn () => $target === null ? null : [
                    'id'    => $target->getKey(),
                    'label' => $this->labelFor($target),
                ]
            ),
        ];
    }

    /** Whether the signed-in user passes the type's registered ability, if any. */
    protected function viewable(Request $request, object $target): bool
    {
        $registry = app(FavoritableRegistry::class);
        $alias    = $registry->aliasForType($this->favoritable_type);
        $ability  = $alias !== null && $registry->has($alias) ? $registry->get($alias)['ability'] : null;

        return $ability === null || $request->user()?->can($ability, $target) === true;
    }

    /**
     * A human label without knowing the model.
     *
     * Tries the conventional columns in order. A project wanting something
     * else gives its model a `favoriteLabel()`.
     */
    protected function labelFor(object $target): string
    {
        if (method_exists($target, 'favoriteLabel')) {
            return (string) $target->favoriteLabel();
        }

        foreach (['title', 'name', 'label', 'subject'] as $column) {
            $value = $target->{$column} ?? null;

            if (is_string($value) && $value !== '') {
                return $value;
            }
        }

        return class_basename($target).' #'.$target->getKey();
    }
}
