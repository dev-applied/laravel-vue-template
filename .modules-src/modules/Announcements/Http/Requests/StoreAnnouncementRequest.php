<?php

declare(strict_types=1);

namespace Modules\Announcements\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Modules\Announcements\Models\Announcement;

class StoreAnnouncementRequest extends FormRequest
{
    public function authorize(): bool
    {
        // The route is gated by the `manage-announcements` ability. A project
        // without a Gate definition denies by default, which is the safe way
        // round for a surface that broadcasts to every user.
        return true;
    }

    public function rules(): array
    {
        return [
            'title'                    => ['required', 'string', 'max:255'],
            'body'                     => ['required', 'string', 'max:5000'],
            'level'                    => ['sometimes', Rule::in(Announcement::LEVELS)],
            'placement'                => ['sometimes', Rule::in(Announcement::PLACEMENTS)],
            'audience'                 => ['sometimes', 'string', 'max:255'],
            'dismissible'              => ['sometimes', 'boolean'],
            'requires_acknowledgement' => ['sometimes', 'boolean'],
            'action_label'             => ['nullable', 'string', 'max:64', 'required_with:action_url'],
            // A web address or an in-app path: AppAnnouncementDialog opens an
            // http(s) link in the browser and routes a /path inside the app.
            // Anything else was saved and then went nowhere when clicked.
            'action_url' => ['nullable', 'string', 'max:2048', 'required_with:action_label', 'regex:#^(https?://\S+|/\S*)$#i'],
            'starts_at'  => ['nullable', 'date'],
            // An announcement whose window closes before it opens is never
            // shown to anyone, and nothing about the UI would tell you why.
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
        ];
    }

    /**
     * The names the dialog shows, so a server error reads "The button link
     * field is required when button label is present." instead of naming
     * action_url and action_label, which the user never sees.
     */
    public function attributes(): array
    {
        return [
            'body'         => 'message',
            'starts_at'    => 'start date',
            'ends_at'      => 'end date',
            'action_label' => 'button label',
            'action_url'   => 'button link',
        ];
    }

    public function messages(): array
    {
        return [
            'action_url.regex' => 'Enter a web address starting with https:// or a page in this app starting with /.',
        ];
    }
}
