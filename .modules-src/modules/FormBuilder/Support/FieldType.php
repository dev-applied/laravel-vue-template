<?php

declare(strict_types=1);

namespace Modules\FormBuilder\Support;

use Carbon\CarbonImmutable;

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
     * @return list<string|list<string>>
     */
    public static function rulesFor(array $field): array
    {
        $type     = $field['type'] ?? self::TEXT;
        $required = (bool) ($field['required'] ?? false);
        $choices  = in_array($type, self::CHOICE_TYPES, true)
            ? array_column((array) ($field['options'] ?? []), 'value')
            : [];

        // One instruction at a time: "abc" is not also a number under 12.
        //
        // An unchecked box sends false, and `required` counts false as an answer,
        // so "I agree to the terms" was accepted unchecked.
        $rules = ['bail', match (true) {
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
            // With choices, the `in` below is the whole check. A choice may
            // store a number or true, and `string` refused those.
            default => $choices === [] ? ['string', 'max:1000'] : [],
        }];

        // A choice field must only accept its own choices. Without this the
        // form is a free-text field wearing a dropdown, and the "options" are
        // a suggestion.
        if ($choices !== []) {
            // As a list, never as one string: Laravel splits a string on
            // commas and reads a backslash as an escape, so a value holding
            // either could not be picked, nor could the choice after it.
            // Beside the `array` rule it checks every item of a multiselect.
            $rules[] = ['in', ...array_map(strval(...), $choices)];
        }

        // Not set on a form saved before the setting existed. Such a form goes
        // on accepting every number it accepted then.
        if ($type === self::NUMBER && isset($field['decimals'])) {
            $rules[] = 'decimal:0,'.$field['decimals'];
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
     * What to say when an answer breaks one of those rules: a short instruction
     * that does not repeat the question, which is right above it and can be a
     * whole sentence. A rule added above needs its words here.
     *
     * @param  array<string, mixed>  $field
     * @return array<string, string>
     */
    public static function messagesFor(array $field): array
    {
        $type = $field['type'] ?? self::TEXT;
        $min  = $field['min'] ?? null;
        $max  = $field['max'] ?? null;

        // The page checks a number before it is sent, and says the same:
        // numberProblem() in resources/ts/utils/formNumbers.ts.
        $range = match (true) {
            $min !== null && $max !== null => "Enter a number from {$min} to {$max}.",
            $min !== null                  => "Enter a number of {$min} or more.",
            default                        => "Enter a number of {$max} or less.",
        };

        return [
            'accepted' => 'Check this box to continue.',
            'required' => match ($type) {
                self::SELECT, self::RADIO => 'Choose an option.',
                self::MULTISELECT         => 'Choose at least one option.',
                default                   => 'This question is required.',
            },
            'array'   => 'Choose from the list.',
            'boolean' => 'Check the box or leave it empty.',
            'date'    => 'Enter a date.',
            'decimal' => match ($field['decimals'] ?? null) {
                0       => 'Whole numbers only.',
                1       => 'Use 1 decimal place at most.',
                default => 'Use 2 decimal places at most.',
            },
            'email'   => 'Enter an email address, like name@example.com.',
            'in'      => 'Choose from the list.',
            'max'     => $type === self::NUMBER ? $range : 'Use :max characters at most.',
            'min'     => $range,
            'numeric' => 'Enter a number.',
            'string'  => 'Enter text.',
        ];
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
            // Keyed by hand. array_column() turns 2.5 and 2.7 both into 2.
            $labels = [];

            foreach ((array) ($field['options'] ?? []) as $option) {
                $labels[(string) ($option['value'] ?? '')] = $option['label'] ?? null;
            }

            // Choices were not always checked for a multiselect, so an old
            // answer can hold anything, a nested list included.
            return implode(', ', array_map(
                fn (mixed $choice): string => is_scalar($choice)
                    ? (string) ($labels[(string) $choice] ?? $choice)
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
