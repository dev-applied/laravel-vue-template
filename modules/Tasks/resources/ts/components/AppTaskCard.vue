<script lang="ts">
import {defineComponent, type PropType} from "vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import AppStatusBadge from "@/components/AppStatusBadge.vue"
import {
  PRIORITY_COLORS,
  STATUS_BADGE_MAP,
  STATUS_MEANING,
  type StatusMeaning,
  type Task,
} from "@modules/Tasks/resources/ts/composables/useTasks"

export default defineComponent({
  name: "AppTaskCard",
  components: {AppTimeAgo, AppStatusBadge},
  props: {
    task:      {type: Object as PropType<Task>, required: true},
    draggable: {type: Boolean, default: false},
    /**
     * Whether opening the card does anything.
     *
     * The card emitted `open` and rendered as `v-card--link` unconditionally,
     * so on the board it had pointer-cursor link styling and clicking it did
     * NOTHING — TaskBoardPage never bound the listener, and there is no task
     * detail route for it to reach. A control that looks interactive and is
     * not is worse than no control.
     *
     * A project that adds a detail view sets this and binds @open; that also
     * turns on the keyboard path, because a mouse-only card is not a control
     * either.
     */
    clickable: {type: Boolean, default: false},
    /**
     * Whether to spell the status out on the card.
     *
     * On the board the COLUMN already says the status, so a badge on every card
     * repeats it twenty times. In a flat list nothing else carries it, so the
     * badge is the only thing naming the state and has to be there.
     */
    showStatus: {type: Boolean, default: false},
  },
  emits: ['open', 'dragstart', 'dragend'],
  computed: {
    /**
     * Bound with `v-on` rather than `@click`, because Vuetify infers
     * `v-card--link` — pointer cursor, hover elevation — from a click listener
     * EXISTING. An inert handler (`@click="clickable && ..."`) still counts, so
     * the card kept advertising a click it would not perform. Absent, not inert.
     */
    openListeners(): Record<string, (e: Event) => void> {
      if (! this.clickable) {
        return {}
      }

      const open = () => this.$emit('open', this.task)

      return {
        click: open,
        keydown: (e: Event) => {
          const key = (e as KeyboardEvent).key

          if (key === 'Enter' || key === ' ') {
            e.preventDefault()
            open()
          }
        },
      }
    },
    /**
     * Drives the status rail. Overdue outranks the status itself: a task that is
     * technically "in progress" but late is the thing a person needs to see, and
     * the rail is the only device on the card loud enough to say so.
     *
     * The rail never carries meaning alone — the board column or the status
     * badge always names the same state in words — so color-blind and
     * screen-reader users lose nothing by not seeing it.
     */
    meaning(): StatusMeaning {
      const status = STATUS_MEANING[this.task.status]

      // Severity order: blocked outranks overdue. Escalating a late task to
      // `attention` USED to override `blocked`, so a task that was both
      // blocked and nine days late rendered amber while a blocked task due
      // tomorrow rendered red — the more urgent of the two looked calmer.
      if (this.task.isClosed || status === 'blocked') {
        return status
      }

      return this.task.isOverdue ? 'attention' : status
    },
    priorityColor(): string {
      return PRIORITY_COLORS[this.task.priority] ?? 'default'
    },
    statusMap(): Record<string, {color: string, icon?: string, label?: string}> {
      return STATUS_BADGE_MAP
    },
    initials(): string {
      const name = this.task.assignee?.name ?? ""
      return name.split(/\s+/).filter(Boolean).map((p) => p[0]).slice(0, 2).join("").toUpperCase()
    },
  },
})
</script>

<template>
  <v-card
    class="app-task-card app-rail mb-2"
    :class="[`app-rail--${meaning}`, {'app-task-card--closed': task.isClosed}]"
    :draggable="draggable"
    variant="flat"
    border
    :role="clickable ? 'button' : undefined"
    :tabindex="clickable ? 0 : undefined"
    v-on="openListeners"
    @dragend="$emit('dragend')"
    @dragstart="$emit('dragstart', task, $event)"
  >
    <v-card-text class="app-task-card__body">
      <div class="d-flex align-start ga-2">
        <div class="flex-grow-1 min-width-0">
          <div
            class="text-body-medium"
            :class="{'text-decoration-line-through text-medium-emphasis': task.isClosed}"
          >
            {{ task.title }}
          </div>

          <div class="d-flex align-center ga-2 mt-1 flex-wrap">
            <AppStatusBadge
              v-if="showStatus"
              :map="statusMap"
              size="x-small"
              :value="task.status"
              variant="tonal"
            />

            <v-chip
              v-if="task.priority !== 'normal'"
              :color="priorityColor"
              density="comfortable"
              size="x-small"
              variant="tonal"
            >
              {{ task.priority }}
            </v-chip>

            <!-- v-show, not v-if: this card carries drag listeners, and
                 tearing the subtree down mid-interaction kills the drag. -->
            <span
              v-show="task.dueAt"
              class="d-inline-flex align-center ga-1 text-body-small"
              :class="task.isOverdue ? 'text-error' : 'text-medium-emphasis'"
            >
              <v-icon
                icon="schedule"
                size="12"
              />
              <AppTimeAgo :value="task.dueAt" />
            </span>
          </div>
        </div>

        <v-avatar
          v-if="task.assignee"
          color="primary"
          size="28"
          :title="task.assignee.name"
          variant="tonal"
        >
          <span class="text-body-small">{{ initials }}</span>
        </v-avatar>
      </div>
    </v-card-text>
  </v-card>
</template>

<style scoped lang="scss">
@use "../../scss/rail";

.min-width-0 {
  min-width: 0;
}

.app-task-card {
  border-radius: var(--v-module-card-radius, 12px);
  transition: opacity var(--v-module-motion-fast, 120ms) ease;

  &__body {
    padding: var(--v-module-gutter, 16px);
  }

  // Closed work is muted by its struck-through, medium-emphasis title, not by
  // fading the card: 72% opacity took the badges' text under 3:1.

  &[draggable="true"] {
    cursor: grab;
  }

  &[draggable="true"]:active {
    cursor: grabbing;
  }
}

.app-rail {
  @include rail.status-rail;
}

@media (prefers-reduced-motion: reduce) {
  .app-task-card {
    transition: none;
  }
}
</style>
