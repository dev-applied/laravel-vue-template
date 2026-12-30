<?php

declare(strict_types=1);

namespace Modules\FormBuilder\Support;

use Carbon\CarbonImmutable;
use Illuminate\Validation\Rule;

/**
 * The field types a form may contain.
 *
 * A closed list on purpose. An open one means the renderer meets a type it has
 * no component for and renders nothing — a required field the person cannot
 * see and cannot fill in, and a form that can never be submitted.
 */
class FieldType
{
    public const TEXT = 'text';

    public const TEXTAREA = 'textarea';

    public const EMAIL = 'email';

    public const NUMBER = 'number';

    public const DATE = 'date';

    public const SELECT = 'select';

    public const MULTISELECT = 'multiselect';

    public const RADIO = 'radio';

    public const CHECKBOX = 'checkbox';

    public const ALL = [
        self::TEXT, self::TEXTAREA, self::EMAIL, self::NUMBER,
        self::DATE, self::SELECT, self::MULTISELECT, self::RADIO, self::CHECKBOX,
    ];

    /** Types whose answer is chosen from a declared list. */
    public const CHOICE_TYPES = [self::SELECT, self::MULTISELECT, self::RADIO];

    /**
     * Validation rules for one field, derived from its definition.
     *
     * @param  array<string, mixed>  $field
     * @return list<string>
     */
    public static function rulesFor(array $field): array
    {
        $type     = $field['type'] ?? self::TEXT;
        $required = (bool) ($field['required'] ?? false);

        // An unticked box sends false, and `required` counts false as an answer,
        // so "I agree to the terms" was accepted unticked.
        $rules = [match (true) {
            $required && $type === self::CHECKBOX => 'accepted',
            $required                             => 'required',
            default                               => 'nullable',
        }];

        $rules = [...$rules, ...match ($type) {
            self::EMAIL       => ['email', 'max:255'],
            self::NUMBER      => ['numeric'],
            self::DATE        => ['date'],
            self::TEXTAREA    => ['string', 'max:10000'],
            self::CHECKBOX    => ['boolean'],
            self::MULTISELECT => ['array'],
            default           => ['string', 'max:1000'],
        }];

        // A choice field must only accept its own choices. Without this the
        // form is a free-text field wearing a dropdown, and the "options" are
        // a suggestion.
        $choices = array_column((array) ($field['options'] ?? []), 'value');

        if (in_array($type, self::CHOICE_TYPES, true) && $choices !== []) {
            // Rule::in quotes each value. Joined by hand, a value with a comma
            // in it was read as two and could never be picked. Beside the
            // `array` rule it checks every item of a multiselect.
            $rules[] = (string) Rule::in($choices);
        }

        if (isset($field['min']) && in_array($type, [self::NUMBER], true)) {
            $rules[] = 'min:'.$field['min'];
        }

        if (isset($field['max']) && in_array($type, [self::NUMBER], true)) {
            $rules[] = 'max:'.$field['max'];
        }

        return $rules;
    }

    /**
     * One stored answer in words a person can read: a choice's label instead of
     * its stored value, Yes or No instead of a boolean. Null when unanswered.
     *
     * Pass the definition the answer was COLLECTED under (the submission's
     * snapshot). Against the live form, a renamed choice would change what
     * everyone who already picked it appears to have said.
     *
     * @param  array<string, mixed>  $field
     */
    public static function display(array $field, mixed $value): ?string
    {
        if ($value === null || $value === '' || $value === []) {
            return null;
        }

        $type = $field['type'] ?? self::TEXT;

        if (in_array($type, self::CHOICE_TYPES, true)) {
            $labels = array_column((array) ($field['options'] ?? []), 'label', 'value');

            // Choices were not always checked for a multiselect, so an old
            // answer can hold anything, a nested list included.
            return implode(', ', array_map(
                fn (mixed $choice): string => is_scalar($choice)
                    ? (string) ($labels[$choice] ?? $choice)
                    : (string) json_encode($choice),
                (array) $value,
            ));
        }

        if ($type === self::CHECKBOX) {
            return $value ? 'Yes' : 'No';
        }

        // A calendar date, so no time zone is involved. Anything else the
        // `date` rule lets through ("next Friday") is shown as it was sent.
        if ($type === self::DATE && preg_match('/^\d{4}-\d{2}-\d{2}/', (string) $value)) {
            return CarbonImmutable::parse(mb_substr((string) $value, 0, 10))->format('M j, Y');
        }

        return is_scalar($value) ? (string) $value : (string) json_encode($value);
    }
}
