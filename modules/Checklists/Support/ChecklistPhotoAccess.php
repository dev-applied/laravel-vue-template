<?php

declare(strict_types=1);

namespace Modules\Checklists\Support;

use Illuminate\Contracts\Auth\Authenticatable;
use Modules\Checklists\Models\Checklist;
use Modules\Files\Models\File;
use Modules\Files\Support\FileAccess;

/**
 * Whoever may read a checklist may open the photos attached to it.
 *
 * Wraps the project's own FileAccess, which still decides every other file and
 * every delete. Without this only the uploader could see a photo, because that
 * is the rule the Files module ships with.
 */
class ChecklistPhotoAccess implements FileAccess
{
    public function __construct(
        public readonly FileAccess $underlying,
        private readonly ChecklistSubjects $subjects,
    ) {}

    public function canView(File $file, ?Authenticatable $user): bool
    {
        return $this->isOnReadableChecklist($file, $user) || $this->underlying->canView($file, $user);
    }

    public function canDelete(File $file, ?Authenticatable $user): bool
    {
        return $this->underlying->canDelete($file, $user);
    }

    private function isOnReadableChecklist(File $file, ?Authenticatable $user): bool
    {
        return Checklist::query()
            ->whereHas('responses', fn ($query) => $query->where('file_id', $file->getKey()))
            ->get()
            ->contains(function (Checklist $checklist) use ($user): bool {
                $subject = $this->subjects->subjectOf($checklist);

                return $subject !== null && $this->subjects->read($subject, $user)->allowed();
            });
    }
}
