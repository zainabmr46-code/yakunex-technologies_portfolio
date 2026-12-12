<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('enquiries', function (Blueprint $table) {
            $table->dropUnique('enquiries_email_unique');
            $table->string('email', 255)->change();
            $table->string('company', 160)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('enquiries', function (Blueprint $table) {
            $table->string('email', 150)->change();
            $table->string('company', 150)->nullable()->change();
            $table->unique('email');
        });
    }
};
