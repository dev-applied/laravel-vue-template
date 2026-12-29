<?php

declare(strict_types=1);

namespace App\Http\Controllers;

use ArgumentCountError;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use TypeError;

/**
 * Which defined gates the signed-in user passes, so the side menu only offers
 * screens the server will let them use.
 *
 * Module screens are gated on the server (`can:manage-invitations`,
 * `view-sms-log`) and the browser had no way to know, so the menu listed them
 * for everyone and they opened onto a 403. A gate that needs a model argument
 * cannot be answered without one and is left out. A gate a project has not
 * defined is absent too, and the server denies it, so the menu hides it.
 *
 * `names[]` asks about abilities by name as well. The menu sends the ones its
 * entries need, because a project that grants a super-admin everything with
 * Gate::before() defines no gate for them, and the menu then hid every gated
 * screen from the one person the server lets into all of them.
 */
class AbilityController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $request->validate([
            'names'   => ['sometimes', 'array', 'max:100'],
            'names.*' => ['string', 'max:100'],
        ]);

        $user = $request->user();

        $abilities = collect(Gate::abilities())
            ->keys()
            ->merge($request->input('names', []))
            ->unique()
            ->mapWithKeys(function (string $ability) use ($user): array {
                try {
                    return [$ability => $user->can($ability)];
                } catch (ArgumentCountError|TypeError) {
                    return [];
                }
            })
            ->all();

        return response()->json(['abilities' => (object) $abilities]);
    }
}
