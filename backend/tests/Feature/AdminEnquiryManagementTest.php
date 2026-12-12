<?php

namespace Tests\Feature;

use App\Models\Enquiry;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AdminEnquiryManagementTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_search_and_paginate_enquiries(): void
    {
        $this->authenticateAdmin();
        Enquiry::create($this->enquiryData(['name' => 'Ada Searchable']));
        Enquiry::create($this->enquiryData(['name' => 'Grace Searchable']));
        Enquiry::create($this->enquiryData(['name' => 'No Match']));

        $response = $this->getJson('/api/admin/enquiries?search=Searchable&per_page=1');

        $response->assertOk()
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('summary.total', 3);
    }

    public function test_admin_can_set_closed_status_and_archive_then_restore_an_enquiry(): void
    {
        Mail::fake();
        $this->authenticateAdmin();
        $enquiry = Enquiry::create($this->enquiryData());

        $this->patchJson("/api/admin/enquiries/{$enquiry->id}", ['status' => 'Closed'])
            ->assertOk();
        $this->assertDatabaseHas('enquiries', ['id' => $enquiry->id, 'status' => 'Closed']);

        $this->patchJson("/api/admin/enquiries/{$enquiry->id}/archive", ['archived' => true])
            ->assertOk();
        $this->assertDatabaseHas('enquiries', ['id' => $enquiry->id, 'is_archived' => true]);
        $this->getJson('/api/admin/enquiries?view=archived')->assertJsonCount(1, 'data');

        $this->patchJson("/api/admin/enquiries/{$enquiry->id}/archive", ['archived' => false])
            ->assertOk();
        $this->assertDatabaseHas('enquiries', ['id' => $enquiry->id, 'is_archived' => false]);
    }

    public function test_admin_can_export_filtered_enquiries_as_csv(): void
    {
        $this->authenticateAdmin();
        Enquiry::create($this->enquiryData(['name' => 'Export Target']));
        Enquiry::create($this->enquiryData(['name' => 'Different Person']));

        $response = $this->get('/api/admin/enquiries/export?search=Export%20Target');

        $response->assertOk()
            ->assertHeader('content-disposition', 'attachment; filename=enquiries.csv');
        $csv = $response->streamedContent();
        $this->assertStringContainsString('Export Target', $csv);
        $this->assertStringNotContainsString('Different Person', $csv);
    }

    private function authenticateAdmin(): void
    {
        $admin = User::factory()->create();
        $admin->forceFill(['is_admin' => true])->save();
        $this->actingAs($admin, 'sanctum');
    }

    private function enquiryData(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Test Enquiry',
            'email' => uniqid('enquiry-', true) . '@example.com',
            'phone' => '555-0100',
            'company' => 'Example Co',
            'need' => 'Web development',
            'timeline' => 'Within a month',
            'message' => 'Please contact me.',
        ], $overrides);
    }
}
