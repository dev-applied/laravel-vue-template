<script lang="ts">
import {defineComponent, type PropType} from "vue"
import AppTaskCard from "@modules/Tasks/resources/ts/components/AppTaskCard.vue"
import {STATUS_LABELS, type Task, type TaskStatus} from "@modules/Tasks/resources/ts/composables/useTasks"

/**
 * One board column. Drop target for cards dragged from other columns.
 */
export default defineComponent({
  name: "AppTaskColumn",
  components: {AppTaskCard},
  props: {
    status: {type: String as PropType<TaskStatus>, required: true},
    tasks:  {type: Array as PropType<Task[]>, default: () => []},
    /** The card currently being dragged, so the column can refuse it up front. */
    dragging: {type: Object as PropType<Task | null>, default: null},
    /** Passed through to the cards — see AppTaskCard's `clickable`. */
    clickable: {type: Boolean, default: false},
  },
  emits: ['drop', 'dragstart', 'dragend', 'open'],
  data() {
    return {over: false}
  },
  computed: {
    label(): string {
      return STATUS_LABELS[this.status] ?? this.status
    },
    accepts(): boolean {
      if (!this.dragging) return false
      if (this.dragging.status === this.status) return true

      // Refuse up front rather than letting the drop 422 — the server says
      // exactly which moves are legal, so the column can gray itself out.
      return this.dragging.nextStatuses.includes(this.status)
    },
    /** True only while a drag is in flight that this column would take. */
    inviting(): boolean {
      return !!this.dragging && this.accepts
    },
  },
  methods: {
    /** Clears the hover ring too — the drop never happened, so nothing should
     *  stay lit up as though it had. */
    onDragEnd() {
      this.over = false
      this.$emit('dragend')
    },
    onDragOver(event: DragEvent) {
      if (!this.accepts) return

      // preventDefault is what marks this a valid drop target.
      event.preventDefault()
      this.over = true
    },
    onDrop(event: DragEvent) {
      this.over = false
      if (!this.accepts) return

      event.preventDefault()
      this.$emit('drop', this.status, this.tasks.length)
    },
  },
})
</script>

<template>
  <section
    :aria-label="`${label}, ${tasks.length} tasks`"
    class="app-task-column"
    :class="{
      'app-task-column--over': over,
      'app-task-column--inviting': inviting,
      'app-task-column--refuses': dragging && !accepts,
    }"
    @dragenter.prevent
    @dragleave="over = false"
    @dragover="onDragOver"
    @drop="onDrop"
  >
    <header class="app-task-column__header">
      <h2 class="text-title-small mb-0">
        {{ label }}
      </h2>
      <span class="app-task-column__count text-body-small">{{ tasks.length }}</span>
    </header>

    <AppTaskCard
      v-for="task in tasks"
      :key="task.id"
      :clickable="clickable"
      draggable
      :task="task"
      @dragend="onDragEnd"
      @dragstart="(t, e) => $emit('dragstart', t, e)"
      @open="$emit('open', $event)"
    />

    <!-- v-show, not v-if: a drag is in flight over this element, and unmounting
         the node the pointer is inside cancels it. -->
    <p
      v-show="!tasks.length"
      class="app-task-column__empty text-body-small text-medium-emphasis mb-0"
    >
      {{ inviting ? 'Drop here' : 'Nothing here' }}
    </p>
  </section>
</template>

<style scoped lang="scss">
.app-task-column {
  display: flex;
  flex-direction: column;
  min-height: var(--v-module-column-min-h, 200px);
  padding: calc(var(--v-module-gutter, 16px) / 2);
  border-radius: var(--v-module-card-radius, 12px);
  background: rgba(var(--v-theme-on-surface), var(--v-module-surface-sunken, 0.04));
  // A transparent ring by default, so turning it solid on hover does not shift
  // the column by two pixels mid-drag.
  outline: 2px dashed transparent;
  outline-offset: -2px;
  transition:
    background var(--v-module-motion-fast, 120ms) ease,
    outline-color var(--v-module-motion-fast, 120ms) ease,
    opacity var(--v-module-motion-fast, 120ms) ease;

  &__header {
    display: flex;
    align-items: center;
    gap: calc(var(--v-module-gutter, 16px) / 2);
    padding: 0 calc(var(--v-module-gutter, 16px) / 4)
             calc(var(--v-module-gutter, 16px) / 2);
  }

  // Reads as a count, not as a chip that might be clickable.
  &__count {
    margin-inline-start: auto;
    font-variant-numeric: tabular-nums;
    color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity, 0.6));
  }

  &__empty {
    padding: calc(var(--v-module-gutter, 16px) * 1.5) 0;
    text-align: center;
  }

  // A drag is up and this column would take it. Says "here" before the pointer
  // arrives, rather than only reacting once it is already over the target.
  &--inviting {
    outline-color: rgba(var(--v-theme-primary), 0.4);
  }

  &--over {
    background: rgba(var(--v-theme-primary), 0.12);
    outline-color: rgb(var(--v-theme-primary));
  }

  &--refuses {
    opacity: 0.45;
  }
}

@media (prefers-reduced-motion: reduce) {
  .app-task-column {
    transition: none;
  }
}
</style>
