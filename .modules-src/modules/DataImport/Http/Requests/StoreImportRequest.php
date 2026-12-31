<?php

declare(strict_types=1);

namespace Modules\DataImport\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\DataImport\Support\ImportRegistry;

class StoreImportRequest extends FormRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'target' => ['required', 'string', Rule::in(app(ImportRegistry::class)->keys())],
            'file'   => ['required', 'file', 'mimes:csv,txt', 'max:20480'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            // The check reads the file's contents, not its name, so a renamed
            // spreadsheet or image named .csv fails it. The default message
            // ("must be a file of type: csv, txt") read as wrong for a file
            // that plainly ends in .csv.
            'file.mimes' => 'This file is not CSV or plain text inside. Save it from your spreadsheet as CSV and choose it again.',
        ];
    }
}
