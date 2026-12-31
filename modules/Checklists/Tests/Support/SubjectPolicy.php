<?php

declare(strict_types=1);

namespace Modules\Checklists\Tests\Support;

use App\Models\User;

/** Stands in for a project's own policy on the record a checklist is about. */
class SubjectPolicy
{
    public const VIEWER = 'viewer@example.test';

    public function view(User $user, User $record): bool
    {
        return $user->is($record) || $user->email === self::VIEWER;
    }

    public function update(User $user, User $record): bool
    {
        return $user->is($record);
    }
}
