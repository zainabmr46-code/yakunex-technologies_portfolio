<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Enquiry;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\Rule;

class AdminEnquiryController extends Controller
{
    public function index(Request $request)
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:200'],
            'status' => ['nullable', Rule::in(['New', 'In Progress', 'Replied', 'Closed'])],
            'view' => ['sometimes', Rule::in(['active', 'archived'])],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:100'],
            'page' => ['sometimes', 'integer', 'min:1'],
        ]);

        $enquiries = $this->filteredEnquiries($filters)
            ->paginate($filters['per_page'] ?? 10)
            ->withQueryString();

        $statusCounts = Enquiry::query()
            ->where('is_archived', false)
            ->selectRaw('status, count(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        return response()->json([
            'data' => $enquiries->items(),
            'meta' => [
                'current_page' => $enquiries->currentPage(),
                'last_page' => $enquiries->lastPage(),
                'per_page' => $enquiries->perPage(),
                'total' => $enquiries->total(),
            ],
            'summary' => [
                'total' => Enquiry::where('is_archived', false)->count(),
                'new' => (int) $statusCounts->get('New', 0),
                'in_progress' => (int) $statusCounts->get('In Progress', 0),
                'replied' => (int) $statusCounts->get('Replied', 0),
                'closed' => (int) $statusCounts->get('Closed', 0),
                'archived' => Enquiry::where('is_archived', true)->count(),
            ],
        ]);
    }

    public function export(Request $request)
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:200'],
            'status' => ['nullable', Rule::in(['New', 'In Progress', 'Replied', 'Closed'])],
            'view' => ['sometimes', Rule::in(['active', 'archived'])],
        ]);

        return response()->streamDownload(function () use ($filters) {
            $output = fopen('php://output', 'w');
            fputcsv($output, [
                'ID',
                'Name',
                'Email',
                'Phone',
                'Company',
                'Need',
                'Timeline',
                'Message',
                'Status',
                'Submitted At',
                'Archived',
            ]);

            foreach ($this->filteredEnquiries($filters)->cursor() as $enquiry) {
                fputcsv($output, [
                    $enquiry->id,
                    $enquiry->name,
                    $enquiry->email,
                    $enquiry->phone,
                    $enquiry->company,
                    $enquiry->need,
                    $enquiry->timeline,
                    $enquiry->message,
                    $enquiry->status,
                    $enquiry->created_at?->toISOString(),
                    $enquiry->is_archived ? 'Yes' : 'No',
                ]);
            }

            fclose($output);
        }, 'enquiries.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    public function archive(Request $request, Enquiry $enquiry)
    {
        $validated = $request->validate([
            'archived' => ['required', 'boolean'],
        ]);

        $enquiry->update(['is_archived' => $validated['archived']]);

        return response()->json([
            'message' => $validated['archived'] ? 'Enquiry archived.' : 'Enquiry restored.',
            'enquiry' => $enquiry->fresh(),
        ]);
    }

    public function update(Request $request, Enquiry $enquiry)
    {
        $validated = $request->validate([
            'status' => [
                'required',
                Rule::in(['New', 'In Progress', 'Replied', 'Closed']),
            ],
        ]);

        $oldStatus = $enquiry->status;
        $enquiry->status = $validated['status'];
        $enquiry->save();

        if ($oldStatus !== $enquiry->status) {
            try {
                $visitor = $enquiry;

                Mail::raw(
                    "Hello {$visitor->name},\n\n" .
                        "Thank you for contacting Yakunex Technologies.\n\n" .
                        "Your enquiry status has been updated to: {$visitor->status}.\n\n" .
                        "We will keep you informed about your enquiry.\n\n" .
                        "Best regards,\n" .
                        "Yakunex Technologies",
                    function ($message) use ($visitor) {
                        $message->to($visitor->email)
                            ->subject('Your Enquiry Status - Yakunex Technologies');
                    }
                );
            } catch (\Throwable $exception) {
                Log::error('Enquiry status email failed.', [
                    'enquiry_id' => $enquiry->id,
                    'error' => $exception->getMessage(),
                ]);
            }
        }

        return response()->json([
            'message' => 'Enquiry status updated.',
            'enquiry' => $enquiry->fresh(),
        ]);
    }

    public function destroy(Enquiry $enquiry)
    {
        $enquiry->delete();

        return response()->json([
            'message' => 'Enquiry deleted.',
        ]);
    }

    private function filteredEnquiries(array $filters): Builder
    {
        $query = Enquiry::query()
            ->where('is_archived', ($filters['view'] ?? 'active') === 'archived')
            ->latest();

        if (!empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }

        if (!empty($filters['search'])) {
            $search = '%' . $filters['search'] . '%';
            $query->where(function (Builder $query) use ($search) {
                $query->where('name', 'like', $search)
                    ->orWhere('email', 'like', $search)
                    ->orWhere('phone', 'like', $search)
                    ->orWhere('company', 'like', $search)
                    ->orWhere('need', 'like', $search)
                    ->orWhere('timeline', 'like', $search)
                    ->orWhere('message', 'like', $search);
            });
        }

        return $query;
    }
}
