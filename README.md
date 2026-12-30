<p align="center"><a href="https://appliedimagination.com" target="_blank"><img src="https://laravelvuespa.com/preview-dark.png" width="400" alt="Applied Imagination"></a></p>

# Applied Imagination — Laravel + Vue Template

Starting point for Applied Imagination client projects on the Laravel + Vue stack. Bootstrap one of these per new project and rename the things called out in the **Bootstrap a new project** checklist below.

- [Bootstrap a new project](#bootstrap-a-new-project)
- [Stack](#stack)
- [Running locally](#running-locally)
- [Common commands](#common-commands)
- [Mobile (Capacitor)](#mobile-capacitor)
- [Architecture notes](#architecture-notes)
- [Deployment](#deployment)
- [For AI agents](#for-ai-agents)

## Bootstrap a new project

After cloning this template into a new project directory:

1. Set `APP_NAME`, `APP_DOMAIN`, `DOCKER_DOMAIN`, `DOCKER_ROUTER`, and `DB_DATABASE` in `.env` (copy from `.env.example` first).
2. `docker compose up -d` — boots PHP/Apache + Vite dev server on Traefik.
3. `docker compose exec webserver php artisan key:generate`
4. `docker compose exec webserver php artisan migrate`
5. `docker compose exec webserver php artisan db:seed`
6. Update `.github/CODEOWNERS` and `.github/workflows/*` for the new project.
7. If the project needs roles/permissions: `composer require spatie/laravel-permission && php artisan vendor:publish --provider="Spatie\Permission\PermissionServiceProvider"` (the template ships without it — Dec 2025 L12 upgrade removed it deliberately).

## Stack

**Backend** (`composer.json`):

| Package                            | Purpose                                                       |
| ---------------------------------- | ------------------------------------------------------------- |
| `laravel/framework ^13`            | App framework (PHP ^8.4)                                      |
| `laravel/sanctum ^4.3`             | API token + SPA cookie auth (used by the Auth module)         |
| `sentry/sentry-laravel ^4.20`      | Error & log monitoring                                        |
| `imagine/imagine ^1.3`             | Image manipulation (used by file pipeline)                    |
| `league/flysystem-aws-s3-v3 ^3.29` | S3 disk for uploaded files                                    |
| `laravel/tinker ^2.9`              | REPL                                                          |
| **Dev-only**                       |                                                               |
| `pestphp/pest ^4`                  | Test runner (parallel; type-coverage plugin installed)        |
| `laravel/pint ^1.24`               | Code style — config in `pint.json`                            |
| `laravel/wayfinder ^0.1.13`        | Generates TS types from Laravel routes/controllers            |
| `laravel/boost ^2.5`               | AI agent enablement (Laravel introspection MCP tools)         |
| `scrumble-nl/laravel-model-ts-type ^10.5` | Generates TS types from Eloquent models                |
| `spatie/laravel-ray ^1.40`         | Dev-time debugger                                             |

**Frontend** (`package.json`):

| Package                  | Purpose                                              |
| ------------------------ | ---------------------------------------------------- |
| `vue ^3`                 | Framework (Options API + `defineComponent` style)    |
| `vuetify ^3`             | Component library (Material design)                  |
| `pinia ^3`               | State (`stores/`: app, message, user)                |
| `vue-router ^4`          | Routing — uses a custom DSL in `resources/ts/router/`|
| `@sentry/vue ^10`        | Frontend error monitoring                            |
| `@unhead/vue ^2`         | Head/meta management                                 |
| `@vueuse/core ^13`       | Composition utilities                                |
| `axios ^1`               | HTTP — wrapped in the `axios.ts` plugin              |
| `dayjs`                  | Dates — wrapper in `utils/dayjs.ts`                  |
| `vite ^7`, `vitest ^3`   | Build + tests                                        |
| `@capacitor/core ^8.5`   | Native runtime (see [Mobile (Capacitor)](#mobile-capacitor)) |

**Component library** (`resources/ts/components/`):
`AppDialog`, `AppListTable`, `AppPaginationTable`, `AppTable`, `AppLoader`, `AppMessages`, `AppPasswordValidation`, `AppServerValidationForm`, `UpdateDetector`, plus form fields: `AppAddressField`, `AppAutoComplete` (own folder), `AppCombobox`, `AppDateInput`, `AppMaskField`.

The file components (`AppFileUpload`, `AppFileUploadBtn`, `AppFileDropzone`, `AppLightBoxImage`, `AppFileImage`, `AppFileLink`) moved into `modules/Files`. Run `php artisan module:add Files` to get them.

**Composables** (`resources/ts/composables/`): `useAuth`, `useHttp`, `usePaginationData`, `useProxy`, `useRoute`, `useTime`, `useValidators`. (`useFile` / `useFileUpload` / `useFileLink` ship with `modules/Files`.)

**Plugins** (`resources/ts/plugins/`): `auth`, `axios`, `backButton`, `breadcrumbs`, `confirm`, `errorHandler`, `file`, `routeTo`, `versioning`, `vuetify`. Plugins register `this.$auth`, `this.$http`, `this.$error`, `this.$routeTo`, etc. as global properties — pages use the Options API style throughout.

## Running locally

### Docker (recommended)

1. Install [Traefik Dockerized](https://github.com/Devin345458/traefik-dockerized) if you haven't already.
2. Copy `.env.example` → `.env` and set `DOCKER_DOMAIN`, `DOCKER_ROUTER`.
3. `docker compose up -d`
4. Open `https://<DOCKER_DOMAIN>` (Traefik provides TLS automatically).

The `webserver` service runs Apache + PHP via `thecodingmachine/php` (Xdebug pre-wired). The `frontend` service runs Vite dev with HMR proxied through Traefik at `/hmr`.

Optional services in `docker-compose.yml` ship commented out — uncomment the block under the matching header to enable it:

| Header comment | Enables |
|----------------|---------|
| `Uncomment the 3 lines below to enable the scheduler cron` | `php artisan schedule:run` every minute |
| `Uncomment the service below to enable horizon` | Horizon queue worker |
| `Uncomment the service below to enable the stripe webhook listener` | `stripe listen` forwarding webhooks to `webserver:80` |

### Networking

Two networks are declared:

- **`default`** — the external, shared `nginx-proxy` network from [Traefik Dockerized](https://github.com/Devin345458/traefik-dockerized). Needed for Traefik routing and for the shared `mysqldb8` / `redis` containers.
- **`app`** — created per compose project (as `<project>_app`). Private to this stack.

Every stack on `nginx-proxy` registers its service names as DNS aliases there, and this template names its services `webserver` / `frontend`. That means `webserver` is **ambiguous on `nginx-proxy`** — Docker round-robins it across every project (and every git worktree of every project) currently up. The `app` network exists so service-to-service traffic resolves inside one project only.

Rule of thumb for a new service: put it on `app`, and add `default` **only** if it needs Traefik or the shared MySQL/Redis. `stripe-cli` is the worked example — it is deliberately kept off `nginx-proxy` so `--forward-to webserver:80` cannot deliver webhooks into a different client project's app.

### Local AMP

Point Apache/Nginx at `public/` if you can't use Docker. Not recommended — the rest of the team and CI run Docker.

## Common commands

All artisan/composer/npm commands run inside the `webserver` container. That is the compose **service** name from `docker-compose.yml` — it is not `DOCKER_ROUTER`, which is only the Traefik router label.

```sh
# Tests
docker compose exec webserver composer ci                # pint --test + pest --parallel
docker compose exec webserver ./vendor/bin/pest --filter=Auth

# Code style
docker compose exec webserver composer format            # pint --parallel (auto-fix)

# DB
docker compose exec webserver php artisan migrate
docker compose exec webserver php artisan migrate:fresh --seed

# Regenerate frontend types from Laravel routes/models
docker compose exec webserver composer typescript        # runs wayfinder:generate

# Scaffold a new Vue page (uses stubs/vue-make-page.stub)
docker compose exec webserver php artisan vue:make-page

# Create a user from the CLI
docker compose exec webserver php artisan create:user

# Add a module from the firm modules repo (prompts its options)
docker compose exec webserver php artisan module:add
```

`npm run dev` / `npm run build` run on the host (or in the `frontend` service if you'd rather).

## Mobile (Capacitor)

The template ships Capacitor 8 wiring but **no `ios/` or `android/` directory**.
Both are gitignored and generated per-machine. A project that never goes native
can ignore this whole section; nothing here runs on a web-only build.

### Toolchain floor

Capacitor 8 raised the minimums. These are hard requirements, not advice:

| Tool           | Minimum                      |
| -------------- | ---------------------------- |
| Node           | 22 (`.nvmrc` pins the major) |
| Xcode          | 26.0                         |
| Android Studio | Otter (2025.2.1)             |
| JDK            | 21                           |
| Android SDK    | platform 36 + build-tools 36 |

**Xcode 26 is the one that bites.** Capacitor 8's iOS binary is built with Swift
6.2 and part of its API sits behind a compiler feature flag that Xcode 16 cannot
see. Building on an older Xcode fails with misleading errors that look like a
broken plugin rather than a stale toolchain: `PluginConfig has no member
getString`, `incorrect argument label (have 'fromHex:', expected 'argb:')`,
`CAPPluginCall has no member reject`. If you see those, check `xcodebuild
-version` before you touch any code. This is [capacitor#8333]
(https://github.com/ionic-team/capacitor/issues/8333), closed as
working-as-intended.

### Activating mobile on a project

```sh
npm install
npm run cap:add:ios          # generates ./ios/     (per-machine, gitignored)
npm run cap:add:android      # generates ./android/ (per-machine, gitignored)

npm run build:capacitor      # web assets -> dist/
npm run cap:sync             # dist/ -> both native projects

npm run cap:run:ios          # or: npm run cap:run:android
```

Set `appId` / `appName` in `capacitor.config.ts` first. App ID convention is
`com.appliedimagination.<projectname>`, no dashes.

`cap sync` is not a build. It copies web assets and refreshes plugin wiring; it
will happily succeed against a native project that cannot compile. Verify with a
real build:

```sh
# Android
cd android && ANDROID_HOME=$HOME/Library/Android/sdk \
  JAVA_HOME=$(/usr/libexec/java_home -v 21) ./gradlew assembleDebug

# iOS
xcodebuild -project ios/App/App.xcodeproj -scheme App \
  -sdk iphonesimulator -configuration Debug \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
```

### iOS uses Swift Package Manager, deliberately

`cap:add:ios` passes `--packagemanager SPM` explicitly. Do not drop that flag.
The bare `cap add ios` command means CocoaPods on Capacitor 7 and SPM on
Capacitor 8, so leaving it off makes the native project depend on which CLI
version the developer happened to have. Two people on the same commit get
different projects.

SPM over CocoaPods because the CocoaPods Specs repo goes read-only at the end of
2026, and the official plugins have already begun skipping CocoaPods publishes.
A project with a genuine reason to stay on CocoaPods can change the flag to
`--packagemanager CocoaPods` and set `platform :ios, '15.0'` in its Podfile, but
that is a per-project exception, not the template default.

### Edge-to-edge and safe areas

Capacitor 8 removed `android.adjustMarginsForEdgeToEdge`. The replacement is the
**SystemBars** plugin, which is bundled inside `@capacitor/core`. There is
nothing to install. It is configured under `plugins.SystemBars` in
`capacitor.config.ts` and is on by default (`insetsHandling: "css"`).

Capacitor reads the real insets from `WindowInsetsCompat` and injects them as
`--safe-area-inset-*` CSS variables. That injection exists because
`env(safe-area-inset-*)` returns `0px` on Android WebView below 140, so
`resources/scss/settings.scss` prefers the injected value and falls back to
`env()`:

```scss
--v-safe-area-top: max(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)), var(--c-safe-area-top, 0px));
```

**Read `--v-safe-area-*`, never `env(safe-area-inset-*)` directly.** Doing the
latter reintroduces the Android bug in whatever component does it. The
`.pt-safe` / `.pa-safe` / `.fab-safe-bottom` helpers in
`resources/scss/safe-area.scss` already resolve correctly.

Styling the bars at runtime goes through `SystemBars.setStyle()` (see
`resources/ts/plugins/nativeInit.ts`), which styles the status bar and the
navigation bar together. `@capacitor/status-bar` is still a dependency for
projects that need its legacy overlay/background APIs, but the kernel no longer
calls it: its `setBackgroundColor()` and `setOverlaysWebView()` have no meaning
under edge-to-edge and Android 15+ ignores them.

## Architecture notes

- **Auth** is a **module**, not baked into the template — add it with `php artisan module:add Auth` (choose Sanctum, or Sanctum + Passport OAuth for OAuth-speaking MCP clients). It provides login/me/logout + impersonation + forgot-password, the `/mcp` server endpoint, and the optional OAuth 2.1 layer. A fresh template has no login until the module is added (usually via `project:init`). See `docs/Authentication.md` + `docs/modules.md`.
- **File pipeline**: ships as `modules/Files`, not in the kernel — `php artisan module:add Files`. Handles upload, sized variant URLs, signed download, view and destroy, and carries its own Vue half. Its `storage` option picks direct multipart upload or presigned PUT straight to S3.
- **WhoDidIt audit trail**: `app/Traits/WhoDidIt.php` + `WhoDidItMixin` adds `created_by` / `updated_by` to any model that uses the trait. Schema helper available via `$table->whoDidIt()`.
- **Router DSL**: `resources/ts/router/` has a custom `RouteDesigner` + `RouteBuilder` + `RouteGroup` API on top of vue-router. See `router/index.ts` for examples.
- **Wayfinder TS types**: Backend route/controller signatures are converted to TS at `resources/ts/types/laravel/` via `composer typescript`. Run after changing routes/controllers; frontend calls then have proper typings.
- **Versioning plugin**: `resources/ts/plugins/versioning/` ships a Vite plugin + a Vue plugin that detects new deploys and prompts the user to reload — paired with `UpdateDetector.vue`.
- **Sentry**: Wired both Laravel-side (config/sentry.php + `app/Exceptions/Sentry.php`) and Vue-side (main.ts + vite plugin uploads sourcemaps). A `sentry_logs` log channel exists in `config/logging.php`.

## Deployment

GitHub Actions, via the [`dev-applied/deploy-action`](https://github.com/dev-applied/deploy-action) reusable workflow. Workflows in `.github/workflows/`:

- `ci.yml` — Pint + Pest parallel on every push (currently `workflow_dispatch` only in the template; enable on PR/push when bootstrapping a real project)
- `deploy-dev.yml`, `deploy-staging.yml`, `deploy-production.yml`, `deploy-releases.yml` — one per environment
- `deploy-lambda.yml` — serverless deploys (see `servers/serverless/`)
- `dependabot-auto-merge.yml`, `dependabot-labels.yml` — dependabot handling

### Two things a new project must set, or the first deploy fails

Both were found by running a real deploy of this template, and **neither error
names the setting that caused it**.

**`PHP_VERSION` repository variable — set it to `8.4`.** The action reads a
repository *variable* (not a workflow input): `PHP_VERSION`, falling back to
`FPM_VERSION`, then to `'8.1'`. This template requires `php ^8.4`, so on the
default `composer install` refuses the lock file and prints a wall of "your php
version (8.1.34) does not satisfy that requirement" naming `brick/math` and
`laravel/framework` — none of which is the problem.

```sh
gh api -X POST repos/OWNER/REPO/actions/variables -f name=PHP_VERSION -f value=8.4
```

**`NODE_VERSION` is already pinned in the workflows here.** The action defaults
it to `16.19.0`, which cannot build Vite 7; it fails as a bare "Compile CSS and
Javascript" step failure that names nothing at all. Keep the pin in step with
the node image in `docker-compose.yml` when you upgrade one.

**Workflows in a repository's first commit do not register.** If you create the
repo and push everything in one go, `gh workflow list` comes back empty and
there is nothing to run — Actions reports `enabled: true` and the files are
correct on the default branch. Touch them in a second commit and they appear.

## For AI agents

Claude Code agents working in this repo should also read `CLAUDE.md` at the project root and the area-specific `CLAUDE.md` files under `resources/ts/`, `app/`, and `database/`. Key rules:

- Never run artisan / composer / npm on the host — always `docker compose exec webserver …`.
- Never hardcode hex / rgba colors in SCSS — use Vuetify CSS vars / theme tokens.
- Never mock the DB in integration tests — use a real DB (Sqlite in-memory is fine for `tests/Unit`).
- When changing a route or controller, run `composer typescript` so frontend types stay in sync.
- Pages and components are Vue 3 + Options API + `defineComponent`. `<script setup>` migration is tracked as a separate effort — don't mix paradigms in one PR.
- `this.$auth`, `this.$http`, `this.$error`, `this.$routeTo`, `this.$confirm`, `this.ROUTES` come from plugins in `resources/ts/plugins/` — read those before guessing API shapes.

If something in this README contradicts what's actually in `composer.json` / `package.json` / the codebase, trust the code and open a PR fixing the README.
