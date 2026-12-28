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
 */
class AbilityController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();

        $abilities = collect(Gate::abilities())
            ->keys()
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
