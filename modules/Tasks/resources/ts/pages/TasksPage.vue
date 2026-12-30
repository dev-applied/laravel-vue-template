<script lang="ts">
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import AppStatusBadge from "@/components/AppStatusBadge.vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import AppSelect from "@/components/fields/AppSelect.vue"
import AppTextField from "@/components/fields/AppTextField.vue"
import useTasks, {
  PRIORITY_COLORS,
  STATUS_BADGE_MAP,
  STATUS_LABELS,
  STATUS_MEANING,
  type StatusMeaning,
  type Task,
} from "@modules/Tasks/resources/ts/composables/useTasks"
import {ROUTES} from "@modules/Tasks/resources/ts/routes"

// Same detection routes.ts uses to decide whether to REGISTER /tasks/board. The
// `list` choice deletes TaskBoardPage.vue, so without this the toggle would be a
// visible button that navigates to a route which does not exist — the module's
// own rule is that a visible button can never produce an error.
const boardGlob = import.meta.glob("/modules/Tasks/resources/ts/pages/TaskBoardPage.vue")
const hasBoard  = !!boardGlob["/modules/Tasks/resources/ts/pages/TaskBoardPage.vue"]

export default defineComponent({
  name: "TasksPage",
  components: {AppEmptyState, AppPageHeader, AppStatusBadge, AppTimeAgo, AppSelect, AppTextField},
  setup() {
    return useTasks()
  },
  data() {
    return {
      hasBoard,
      ROUTES,
      STATUS_BADGE_MAP,
      filters: {status: null as string | null, search: "", mine: false, overdue: false},
      newTitle: "",
      creating: false,
      statuses: [
        {title: "All statuses", value: null},
        ...Object.entries(STATUS_LABELS).map(([value, title]) => ({title, value})),
      ],
    }
  },
  computed: {
    /** True while any filter narrows the list. */
    filtering(): boolean {
      const f = this.filters
      return Boolean(f.status || f.search || f.mine || f.overdue)
    },
    /**
     * Live state in the header subtitle, where someone is already looking. A
     * row of stat tiles would say the same thing and push the list itself below
     * the fold.
     */
    summary(): string {
      // Also while an empty list reloads: after Clear filters the list was
      // still the empty filtered one for a moment, and said "No tasks yet"
      // with tasks on the way.
      if (!this.loaded || (this.loading && !this.tasks.length)) {
        return "Loading tasks"
      }

      if (!this.tasks.length) {
        // "Nothing matches" only when a filter is set; with none it read as
        // if the list were filtered while the body said "No tasks".
        return this.filtering ? "Nothing matches these filters" : "No tasks yet"
      }

      const parts = [`${this.tasks.length} ${this.tasks.length === 1 ? "task" : "tasks"}`]

      if (this.overdueCount) {
        parts.push(`${this.overdueCount} overdue`)
      }

      return parts.join(" · ")
    },
  },
  mounted() {
    this.load()
  },
  methods: {
    clearFilters() {
      this.filters = {status: null, search: "", mine: false, overdue: false}
      this.load()
      // The button goes away with the empty card, which dropped keyboard focus
      // to the top of the page. Search is where a person carries on.
      this.$nextTick(() => (this.$el as HTMLElement).querySelector<HTMLInputElement>(".tasks-filters input")?.focus())
    },
    load() {
      this.fetch({
        status:  this.filters.status ?? undefined,
        search:  this.filters.search || undefined,
        mine:    this.filters.mine ? 1 : undefined,
        overdue: this.filters.overdue ? 1 : undefined,
      })
    },
    async add() {
      if (!this.newTitle.trim()) return

      this.creating = true
      const task = await this.create({title: this.newTitle.trim()})
      this.creating = false

      if (task) this.newTitle = ""
    },
    // POST /tasks/{id}/move, not an update: the server lets anyone who can
    // see a task move it (moving cards is shared work, TaskController::move),
    // while an update is only for its creator or assignee. The buttons sat on
    // every task and failed with a 403 for everyone else.
    async advance(task: Task, status: string) {
      await this.move(task, status as Task["status"], task.position)
    },
    async destroy(task: Task) {
      if (!await this.$confirm("Delete task?", `"${task.title}" will be removed.`, "error", {buttonTrueText: "Delete", buttonFalseText: "Cancel", buttonTrueColor: "error"})) return
      await this.remove(task)
    },
    /**
     * Overdue outranks the status itself — a task that is technically in
     * progress but late is the one a person needs to see first.
     */
    meaning(task: Task): StatusMeaning {
      const status = STATUS_MEANING[task.status]

      // Severity order: blocked outranks overdue. See AppTaskCard.meaning().
      if (task.isClosed || status === "blocked") {
        return status
      }

      return task.isOverdue ? "attention" : status
    },
    statusLabel(status: string): string {
      return STATUS_LABELS[status as keyof typeof STATUS_LABELS] ?? status
    },
    priorityColor(priority: string): string {
      return PRIORITY_COLORS[priority] ?? 'default'
    },
  },
})
</script>

<template>
  <v-container>
    <!-- Title from the route, not hardcoded. A project that calls these
         something else — "Follow-Up Work", "Punch List" — renames the route
         title once and the nav entry, this heading and the browser tab all
         follow. A hardcoded heading means the nav says one thing and the page
         says another, which is how it shipped. -->
    <AppPageHeader
      :subtitle="summary"
      :title="$route.meta.title ?? 'Tasks'"
    >
      <template #actions>
        <!-- Only in the list+kanban variant. The board shipped with nothing
             linking to it in either direction, so the option's whole point was
             reachable only by typing the URL. -->
        <v-btn
          v-if="hasBoard"
          prepend-icon="view_kanban"
          variant="tonal"
          @click="$router.push($routeTo(ROUTES.TASK_BOARD))"
        >
          Board view
        </v-btn>
      </template>
    </AppPageHeader>

    <!-- Controls, not content, so they get a recessed strip rather than a card
         that would read as another piece of the page's substance. -->
    <div class="tasks-filters">
      <AppTextField
        v-model="filters.search"
        class="tasks-filters__field"
        clearable
        density="compact"
        hide-details
        label="Search"
        name="search"
        @update:model-value="load"
      />
      <AppSelect
        v-model="filters.status"
        class="tasks-filters__field"
        density="compact"
        hide-details
        :items="statuses"
        label="Status"
        @update:model-value="load"
      />
      <v-switch
        v-model="filters.mine"
        color="primary"
        density="compact"
        hide-details
        label="Mine"
        @update:model-value="load"
      />
      <v-switch
        v-model="filters.overdue"
        color="warning"
        density="compact"
        hide-details
        label="Overdue"
        @update:model-value="load"
      />
    </div>

    <v-card
      class="tasks-card"
      variant="flat"
      border
    >
      <div class="tasks-add">
        <AppTextField
          v-model="newTitle"
          density="compact"
          hide-details
          label="Add a task"
          name="newTitle"
          @keyup.enter="add"
        />
        <v-btn
          color="primary"
          :disabled="!newTitle.trim()"
          :loading="creating"
          variant="flat"
          @click="add"
        >
          Add
        </v-btn>
      </div>

      <v-divider />

      <v-progress-linear
        v-show="loading"
        indeterminate
      />

      <v-list
        v-if="tasks.length"
        class="pa-0"
        lines="two"
      >
        <v-list-item
          v-for="task in tasks"
          :key="task.id"
          class="tasks-row app-rail"
          :class="[`app-rail--${meaning(task)}`, {'tasks-row--closed': task.isClosed}]"
        >
          <template #title>
            <span :class="{'text-decoration-line-through text-medium-emphasis': task.isClosed}">{{ task.title }}</span>
          </template>

          <template #subtitle>
            <div class="d-flex align-center ga-2 flex-wrap">
              <AppStatusBadge
                :map="STATUS_BADGE_MAP"
                size="x-small"
                :value="task.status"
                variant="tonal"
              />
              <v-chip
                v-if="task.priority !== 'normal'"
                :color="priorityColor(task.priority)"
                density="comfortable"
                size="x-small"
                variant="tonal"
              >
                {{ task.priority }}
              </v-chip>
              <span
                v-if="task.dueAt"
                :class="task.isOverdue ? 'text-warning' : 'text-medium-emphasis'"
              >
                due <AppTimeAgo :value="task.dueAt" />
              </span>
              <span
                v-if="task.assignee"
                class="text-medium-emphasis"
              >· {{ task.assignee.name }}</span>
            </div>
          </template>

          <template #append>
            <div class="d-flex align-center ga-1">
              <!-- One control rather than a button per legal status. Four
                   text buttons per row gave every row a different width, so
                   the right edge of the list was ragged and none of them read
                   as a control. The menu still offers ONLY the statuses the
                   server says are legal, so a visible option can never 422. -->
              <v-menu v-if="task.nextStatuses.length">
                <template #activator="{props}">
                  <v-btn
                    aria-label="Change status"
                    icon="more_horiz"
                    size="small"
                    v-bind="props"
                    variant="text"
                  />
                </template>
                <v-list density="compact">
                  <v-list-item
                    v-for="next in task.nextStatuses"
                    :key="next"
                    @click="advance(task, next)"
                  >
                    <v-list-item-title>Move to {{ statusLabel(next) }}</v-list-item-title>
                  </v-list-item>
                </v-list>
              </v-menu>
              <!-- Only rendered when the API would accept it. A visible button
                   that 403s is the failure this module's README rules out. -->
              <v-btn
                v-if="task.canDelete"
                aria-label="Delete task"
                color="error"
                icon="delete_outline"
                size="small"
                variant="text"
                @click="destroy(task)"
              />
            </div>
          </template>
        </v-list-item>
      </v-list>

      <!-- With a filter set, the list can be empty while tasks exist. This
           card said "No tasks. Add one above" then, which sent people to
           create a task when clearing the filter was the fix. -->
      <AppEmptyState
        v-else-if="loaded && !loading && filtering"
        icon="filter_alt_off"
        description="Clear the filters to see every task."
        title="No matching tasks"
      >
        <template #actions>
          <v-btn
            variant="tonal"
            @click="clearFilters"
          >
            Clear filters
          </v-btn>
        </template>
      </AppEmptyState>

      <AppEmptyState
        v-else-if="loaded && !loading"
        icon="check_circle_outline"
        description="Add one above to get started."
        title="No tasks"
      />
    </v-card>
  </v-container>
</template>

<style scoped lang="scss">
@use "../../scss/rail";

.tasks-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--v-module-gutter, 16px);
  padding: calc(var(--v-module-gutter, 16px) * 0.75) var(--v-module-gutter, 16px);
  margin-bottom: var(--v-module-gutter, 16px);
  border-radius: var(--v-module-card-radius, 12px);
  background: rgba(var(--v-theme-on-surface), var(--v-module-surface-sunken, 0.04));

  // Grows into the space available rather than being pinned to a magic pixel
  // width that goes wrong at every breakpoint it was not measured at.
  &__field {
    flex: 1 1 12rem;
    max-width: 18rem;
  }
}

.tasks-card {
  border-radius: var(--v-module-card-radius, 12px);
  overflow: hidden;
}

.tasks-add {
  display: flex;
  align-items: center;
  gap: calc(var(--v-module-gutter, 16px) / 2);
  padding: var(--v-module-gutter, 16px);
}

.tasks-row {
  @include rail.status-rail;

  // Vuetify fades the whole subtitle to 60%, badges included, which put the
  // status badge's text at 3.8:1. The subtitle stays at full strength and its
  // plain text takes text-medium-emphasis instead, so only the text is muted.
  --v-list-item-subtitle-opacity: 1;

  transition: background var(--v-module-motion-fast, 120ms) ease;

  &:hover {
    background: rgba(var(--v-theme-on-surface), var(--v-module-row-hover, 0.04));
  }

  // A closed task is muted by its struck-through, medium-emphasis title. It
  // used to fade the whole row to 72%, which took its Done badge to 2.8:1.
}

@media (prefers-reduced-motion: reduce) {
  .tasks-row {
    transition: none;
  }
}
</style>
