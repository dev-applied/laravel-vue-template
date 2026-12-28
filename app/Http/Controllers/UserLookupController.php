<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Read-only user typeahead.
 *
 * This is deliberately NOT user management. Any signed-in user needs to be able
 * to answer "who can I assign this to" — that is what every AppAutoComplete
 * pointed at `users` is asking. Management (create / edit / deactivate / delete)
 * lives in the Users module behind `can:manage-users`, at its own path, so a
 * regular user picking an owner never trips an authorization gate.
 */
class UserLookupController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $search = mb_trim((string) $request->query('search', ''));

        $users = User::query()
            ->when($search !== '', function (Builder $query) use ($search) {
                // A name matches when every word is in the first or last name,
                // so a full name finds its person ("Demo S" used to be compared
                // whole with each column and found nobody). Email is matched on
                // the whole term only: one-letter words matched nearly every
                // address ("s" is in ".test"), so the second word narrowed
                // nothing. Grouped so the OR cannot escape past any other
                // constraint added below (the deactivation filter, mostly).
                $words = preg_split('/\s+/', $search) ?: [];

                $query->where(function (Builder $q) use ($words, $search) {
                    $q->where(function (Builder $names) use ($words) {
                        foreach ($words as $word) {
                            $names->where(function (Builder $w) use ($word) {
                                $w->where('first_name', 'like', "%{$word}%")
                                    ->orWhere('last_name', 'like', "%{$word}%");
                            });
                        }
                    })->orWhere('email', 'like', "%{$search}%");
                });
            })
            // Only filter when the Users module has been installed and has run
            // its migration — the kernel `users` table has no such column.
            ->when(
                $request->boolean('include_inactive') === false
                    && \Illuminate\Support\Facades\Schema::hasColumn('users', 'deactivated_at'),
                fn (Builder $query) => $query->whereNull('deactivated_at')
            )
            ->orderBy('first_name')
            ->orderBy('last_name')
            ->limit(50)
            ->get(['id', 'first_name', 'last_name', 'email']);

        // AppAutoComplete sends the current value as selected[]. Add any selected
        // user the search or the 50-row limit left out, so the field shows a name
        // instead of a bare id. Not filtered by deactivation: a deactivated
        // owner is still the current owner.
        $selected = collect((array) $request->query('selected', []))
            ->map(fn ($id) => (int) $id)
            ->filter(fn (int $id) => $id > 0)
            ->diff($users->pluck('id'))
            ->values();

        if ($selected->isNotEmpty()) {
            $users = $users->concat(
                User::query()->whereIn('id', $selected)->get(['id', 'first_name', 'last_name', 'email'])
            );
        }

        return response()->json([
            'data' => $users->map(fn (User $user) => [
                'id'        => $user->id,
                'full_name' => $user->full_name,
                'email'     => $user->email,
            ])->all(),
        ]);
    }
}
