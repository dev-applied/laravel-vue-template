<?php

declare(strict_types=1);

namespace Modules\FormBuilder\Support;

use Illuminate\Support\Str;

/**
 * Checks a form definition before it is saved.
 *
 * A builder UI that lets someone save a broken definition produces a form that
 * 500s for the public and works fine for its author, which is the worst place
 * to find out.
 *
 * @phpstan-type Field array<string, mixed>
 */
class SchemaValidator
{
    /**
     * A generated key always starts with a letter. One that starts with a digit
     * is accepted all the same: forms saved before that was so hold keys like
     * "1st_choice", and renaming a key would put new answers in another column
     * than the ones already collected.
     *
     * `\z`, not `$`, which also matches before a line break at the end.
     */
    private const KEY_PATTERN = '/\A[a-z0-9][a-z0-9_]*\z/';

    /**
     * @return list<string> Human-readable problems; empty means valid.
     */
    public function problems(mixed $schema): array
    {
        return array_merge(...array_values($this->errors($schema)));
    }

    /**
     * The same problems, each under the path of what it is about, relative to
     * the schema: "2.options.0.label" is the first choice of the third field,
     * and "" is the schema as a whole. The form page shows each one under that
     * input, so a problem without a path could only ever be a toast.
     *
     * @return array<string, list<string>> Empty means valid.
     */
    public function errors(mixed $schema): array
    {
        if (! is_array($schema) || $schema === []) {
            return ['' => ['A form needs at least one field.']];
        }

        $errors = [];
        $keys   = [];

        foreach (array_values($schema) as $index => $field) {
            $position = $index + 1;

            if (! is_array($field)) {
                $errors[(string) $index][] = "Field {$position} is not a field definition.";

                continue;
            }

            // Two different situations, deliberately treated differently:
            //
            //  - key ABSENT     — the builder UI did not supply one. normalise()
            //                     derives it from the label, so that is not an
            //                     error.
            //  - key DUPLICATED — the author wrote the same key twice on
            //                     purpose. One answer would silently overwrite
            //                     the other and nothing about the form would
            //                     look wrong, so this is rejected rather than
            //                     quietly renamed.
            $key = $field['key'] ?? '';
            $key = is_scalar($key) ? (string) $key : null;

            if ($key === null || ($key !== '' && ! preg_match(self::KEY_PATTERN, $key))) {
                $errors["{$index}.key"][] = "Field {$position} needs a key of lowercase letters, digits and underscores.";
            } elseif ($key !== '' && in_array($key, $keys, true)) {
                $errors["{$index}.key"][] = "Field {$position} reuses the key [{$key}].";
            } elseif ($key !== '') {
                $keys[] = $key;
            }

            if ($this->isBlank($field['label'] ?? null)) {
                $errors["{$index}.label"][] = "Field {$position} needs a label.";
            }

            foreach (['help' => 'help text', 'placeholder' => 'example answer'] as $property => $name) {
                if (isset($field[$property]) && ! is_string($field[$property])) {
                    $errors["{$index}.{$property}"][] = "The {$name} of field {$position} must be text.";
                }
            }

            $type = $field['type'] ?? FieldType::TEXT;
            $type = is_scalar($type) ? (string) $type : get_debug_type($type);

            if (! in_array($type, FieldType::ALL, true)) {
                $errors["{$index}.type"][] = "Field {$position} has an unknown type [{$type}].";
            }

            if (in_array($type, FieldType::CHOICE_TYPES, true)) {
                foreach ($this->choiceErrors((array) ($field['options'] ?? []), $position) as $path => $messages) {
                    $errors["{$index}.options{$path}"] = $messages;
                }
            }

            if ($type === FieldType::NUMBER) {
                if (isset($field['decimals']) && ! in_array($field['decimals'], [0, 1, 2], true)) {
                    $errors["{$index}.decimals"][] = "The decimal places of field {$position} must be 0, 1 or 2.";
                }

                foreach ($this->rangeErrors($field, $position) as $path => $messages) {
                    $errors["{$index}.{$path}"] = $messages;
                }
            }
        }

        return $errors;
    }

    /**
     * Normalise a definition: fill in keys, drop unknown attributes.
     *
     * @param  array<int, array<string, mixed>>  $schema
     * @return list<array<string, mixed>>
     */
    public function normalise(array $schema): array
    {
        $out = [];

        // Seeded with every EXPLICIT key up front, so a generated key can
        // never collide with one the author wrote — even a later one.
        $seen = array_values(array_filter(array_map(
            fn ($f) => is_array($f) ? (string) ($f['key'] ?? '') : '',
            $schema
        )));

        foreach ($schema as $field) {
            $label = (string) ($field['label'] ?? '');
            $key   = (string) ($field['key'] ?? '');
            $type  = $field['type'] ?? FieldType::TEXT;

            if ($key === '') {
                $key = Str::snake(Str::slug($label, '_')) ?: 'field';

                // "1st choice" and "2027 budget".
                if (! ctype_lower($key[0])) {
                    $key = 'field_'.$key;
                }
            }

            // Deduplicate rather than reject: a builder UI generating keys from
            // labels will produce "email" twice the moment someone adds a
            // second "Email" field.
            $explicit = ((string) ($field['key'] ?? '')) !== '';

            if (! $explicit) {
                $base = $key;
                $n    = 2;
                while (in_array($key, $seen, true)) {
                    $key = $base.'_'.$n++;
                }
                $seen[] = $key;
            }

            $out[] = array_filter([
                'key'         => $key,
                'label'       => $label,
                'type'        => $type,
                'required'    => (bool) ($field['required'] ?? false),
                'help'        => $field['help'] ?? null,
                'placeholder' => $field['placeholder'] ?? null,
                // Checked on a choice field only, so kept on one only.
                'options' => in_array($type, FieldType::CHOICE_TYPES, true) ? $this->storedOptions($field['options']) : null,
                'min'     => $field['min'] ?? null,
                'max'     => $field['max'] ?? null,
                // Left out when it was not sent. See FieldType::rulesFor().
                'decimals' => $type === FieldType::NUMBER ? ($field['decimals'] ?? null) : null,
            ], fn ($v) => $v !== null);
        }

        return $out;
    }

    /**
     * Labels become text. A stored value keeps its type: answers already hold
     * it as a number or as true.
     *
     * @param  array<int, array<string, mixed>>  $options
     * @return list<array<string, mixed>>
     */
    private function storedOptions(array $options): array
    {
        return array_map(
            fn (array $option): array => [...$option, 'label' => (string) $option['label']],
            array_values($options),
        );
    }

    /**
     * @param  array<int, mixed>  $options
     * @return array<string, list<string>>
     */
    private function choiceErrors(array $options, int $position): array
    {
        if ($options === []) {
            // A required dropdown with no options can never be satisfied. The form
            // cannot be submitted, and it looks fine.
            return ['' => ["Field {$position} needs at least one choice."]];
        }

        $errors = [];
        $values = [];

        foreach (array_values($options) as $index => $option) {
            $choice = $index + 1;
            $label  = is_array($option) ? ($option['label'] ?? null) : null;
            $value  = is_array($option) ? ($option['value'] ?? null) : null;
            // false is a value to store, though it reads as "" when cast.
            $hasValue = is_bool($value) || ! $this->isBlank($value);

            if ($this->isBlank($label)) {
                $errors[".{$index}.label"][] = "Choice {$choice} of field {$position} needs a label.";
            } elseif (! $hasValue) {
                $errors[".{$index}.value"][] = "Choice {$choice} of field {$position} needs a value to store.";
            }

            if (! $hasValue) {
                continue;
            }

            // Two choices storing the same value cannot be told apart
            // afterward: picking the second reads back as the first.
            if (in_array((string) $value, $values, true)) {
                $errors[".{$index}.value"][] = "Choice {$choice} of field {$position} stores the same value as another choice.";
            }

            $values[] = (string) $value;
        }

        return $errors;
    }

    /**
     * @param  array<string, mixed>  $field
     * @return array<string, list<string>>
     */
    private function rangeErrors(array $field, int $position): array
    {
        $errors = [];

        $decimals = $field['decimals'] ?? null;

        foreach (['min' => 'minimum', 'max' => 'maximum'] as $bound => $name) {
            if (! isset($field[$bound])) {
                continue;
            }

            $limit = $field[$bound];

            if (! is_numeric($limit)) {
                $errors[$bound][] = "The {$name} of field {$position} must be a number.";
            } elseif (is_int($decimals) && round((float) $limit, $decimals) !== (float) $limit) {
                // The question itself refuses such a number, and names this
                // limit to the person filling it out.
                $errors[$bound][] = "The {$name} of field {$position} ".match ($decimals) {
                    0       => 'must be a whole number.',
                    1       => 'can have 1 decimal place at most.',
                    default => 'can have 2 decimal places at most.',
                };
            }
        }

        // No number is above the one and below the other, so the form could
        // never be submitted and would look fine to its author.
        if ($errors === [] && isset($field['min'], $field['max']) && $field['min'] > $field['max']) {
            $errors['max'][] = "The maximum of field {$position} is below its minimum.";
        }

        return $errors;
    }

    private function isBlank(mixed $value): bool
    {
        return ! is_scalar($value) || mb_trim((string) $value) === '';
    }
}
