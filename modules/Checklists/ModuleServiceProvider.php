<?php

declare(strict_types=1);

namespace Modules\Checklists;

use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;
use Modules\Checklists\Support\ChecklistPhotoAccess;
use Modules\Checklists\Support\ChecklistSubjects;
use Modules\Files\Support\FileAccess;

class ModuleServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        // Shared allow-list: a project declares what is inspectable, and which
        // abilities govern it, from its own AppServiceProvider::boot().
        $this->app->singleton(ChecklistSubjects::class);

        // extend(), so it wraps whichever FileAccess the project ends up binding,
        // in whatever order the providers run. The directory is checked as well
        // because class lookups read composer's cache, which can still name a
        // module that has been deleted.
        if (is_dir(base_path('modules/Files')) && interface_exists(FileAccess::class)) {
            $this->app->extend(FileAccess::class, fn (FileAccess $underlying, Application $app): FileAccess => new ChecklistPhotoAccess(
                $underlying,
                $app->make(ChecklistSubjects::class),
            ));
        }
    }

    public function boot(): void
    {
        $this->loadMigrationsFrom(__DIR__.'/Database/Migrations');

        Route::middleware('api')
            ->prefix('api/v1')
            ->group(__DIR__.'/Routes/api.php');
    }
}
