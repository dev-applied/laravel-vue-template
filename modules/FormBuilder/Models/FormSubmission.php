<?php

declare(strict_types=1);

namespace Modules\FormBuilder\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Modules\FormBuilder\Support\FieldType;

class FormSubmission extends Model
{
    protected $fillable = ['form_id', 'user_id', 'answers', 'schema_snapshot', 'ip_address'];

    protected $casts = [
        'answers'         => 'array',
        'schema_snapshot' => 'array',
    ];

    /** @return BelongsTo<Form, self> */
    public function form(): BelongsTo
    {
        return $this->belongsTo(Form::class);
    }

    /** @return BelongsTo<User, self> */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Answers paired with the labels THEY were collected under.
     *
     * Reads from the snapshot, not the live form. A form edited after the fact
     * would otherwise relabel every answer already collected — someone who
     * answered "Yes" to one question appears to have answered a different one.
     *
     * `value` is what was stored; `display` is that answer in words, using the
     * choices as they read when it was given.
     *
     * @return list<array{key: string, label: string, type: string, value: mixed, display: ?string}>
     */
    public function labelled(): array
    {
        $out = [];

        foreach ((array) $this->schema_snapshot as $field) {
            $key = $field['key'] ?? null;

            if ($key === null) {
                continue;
            }

            $value = $this->answers[$key] ?? null;

            $out[] = [
                'key'     => $key,
                'label'   => $field['label'] ?? $key,
                'type'    => $field['type'] ?? FieldType::TEXT,
                'value'   => $value,
                'display' => FieldType::display($field, $value),
            ];
        }

        return $out;
    }
}
