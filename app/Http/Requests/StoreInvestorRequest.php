<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class StoreInvestorRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:3', 'max:100'],
            'reference' => ['nullable', 'string', 'max:120'],
            'mobile' => ['nullable', 'string', 'max:20'],
            'address' => ['nullable', 'string', 'max:500'],
            'deed_ratio' => ['required', 'integer', 'min:1', 'max:100'],
            'start_profit_month' => ['nullable', 'date'],
            'end_profit_month' => ['nullable', 'date', 'after_or_equal:start_profit_month'],
            'status' => ['required', 'in:active,inactive,closed'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'Investor name is required.',
            'name.min' => 'Name must be at least 3 characters.',
            'deed_ratio.required' => 'Please set the deed tier margin.',
            'deed_ratio.integer' => 'Deed ratio must be a whole number.',
            'deed_ratio.min' => 'Deed ratio must be at least 1%.',
            'deed_ratio.max' => 'Deed ratio cannot exceed 100%.',
            'end_profit_month.after_or_equal' => 'End profit month must be after or equal to start.',
        ];
    }
}
