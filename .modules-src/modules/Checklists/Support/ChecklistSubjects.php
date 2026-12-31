<?php

declare(strict_types=1);

namespace Modules\Checklists\Support;

use Illuminate\Auth\Access\Response;
use Illuminate\Contracts\Auth\Authenticatable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Gate;
use Modules\Checklists\Models\Checklist;
use RuntimeException;

/**
 * What a checklist may be attached to, and who may read and write it there.
 *
 * An allow-list, for the same reason Exports and GlobalSearch use one: the
 * instantiate endpoint takes a subject type off the wire, and without a
 * registry that is an arbitrary-model-lookup endpoint. A project declares what
 * is inspectable:
 *
 *   app(ChecklistSubjects::class)->register('vehicle', Vehicle::class);
 *
 * The KEY is what travels, never the class name. A client sending
 * `App\Models\User` and having it resolved is how an allow-list turns back into
 * the thing it was meant to replace.
 *
 * Register a model once. A stored checklist records the model and not the key,
 * so a second key for the same model would use the first one's abilities.
 */
class ChecklistSubjects
{
    /** @var array<string, array{model: class-string<Model>, read: string|null, write: string|null}> */
    private array $types = [];

    /**
     * The abilities are checked with the Gate against the record itself, so its
     * policy decides. A model with no policy is refused. Pass null to skip a
     * check and let every signed-in user through.
     *
     * @param  class-string<Model>  $model
     * @param  string|null  $read  Needed to see the record's checklists and their photos.
     * @param  string|null  $write  Needed to start, answer and complete them.
     */
    public function register(string $key, string $model, ?string $read = 'view', ?string $write = 'update'): void
    {
        $this->types[$key] = ['model' => $model, 'read' => $read, 'write' => $write];
    }

    public function has(string $key): bool
    {
        return isset($this->types[$key]);
    }

    /** @return class-string<Model> */
    public function modelFor(string $key): string
    {
        return $this->types[$key]['model'] ?? throw new RuntimeException("No checklist subject registered for [{$key}].");
    }

    public function resolve(string $key, int|string $id): Model
    {
        $model = $this->modelFor($key);

        return $model::query()->findOrFail($id);
    }

    /** The record a checklist is about. Null when it is gone, or its model is no longer registered. */
    public function subjectOf(Checklist $checklist): ?Model
    {
        $type = $this->typeFor($checklist->subject_type);

        return $type === null ? null : $type['model']::query()->find($checklist->subject_id);
    }

    /** May this user see the checklists on this record? */
    public function read(Model $subject, ?Authenticatable $user): Response
    {
        return $this->inspect('read', $subject, $user);
    }

    /** May this user start, answer and complete checklists on this record? */
    public function write(Model $subject, ?Authenticatable $user): Response
    {
        return $this->inspect('write', $subject, $user);
    }

    /** @return array<int, string> */
    public function keys(): array
    {
        return array_keys($this->types);
    }

    /** @param  'read'|'write'  $action */
    private function inspect(string $action, Model $subject, ?Authenticatable $user): Response
    {
        $type = $this->typeFor($subject->getMorphClass());

        if ($type === null || $user === null) {
            return Response::deny();
        }

        return $type[$action] === null
            ? Response::allow()
            : Gate::forUser($user)->inspect($type[$action], $subject);
    }

    /** @return array{model: class-string<Model>, read: string|null, write: string|null}|null */
    private function typeFor(string $morphClass): ?array
    {
        foreach ($this->types as $type) {
            if ((new $type['model'])->getMorphClass() === $morphClass) {
                return $type;
            }
        }

        return null;
    }
}
