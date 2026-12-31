<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('checklist_responses', function (Blueprint $table) {
            // Every file view asks which checklists the file is attached to.
            $table->index('file_id');
        });
    }

    public function down(): void
    {
        Schema::table('checklist_responses', function (Blueprint $table) {
            $table->dropIndex(['file_id']);
        });
    }
};
