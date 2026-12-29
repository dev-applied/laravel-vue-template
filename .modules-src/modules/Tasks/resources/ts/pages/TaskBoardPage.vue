<script lang="ts">
import {defineComponent} from "vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import AppTaskColumn from "@modules/Tasks/resources/ts/components/AppTaskColumn.vue"
import useTasks, {type Task, type TaskStatus} from "@modules/Tasks/resources/ts/composables/useTasks"
import {ROUTES} from "@modules/Tasks/resources/ts/routes"

export default defineComponent({
  name: "TaskBoardPage",
  components: {AppPageHeader, AppTaskColumn},
  setup() {
    return useTasks()
  },
  data() {
    // No glob guard in this direction: TasksPage exists in every variant, so
    // the way back is always safe to render.
    return {
      ROUTES,
      dragging: null as Task | null,
      columns: ['todo', 'in_progress', 'blocked', 'done'] as TaskStatus[],
    }
  },
  computed: {
    /**
     * The header subtitle carries the board's live state, so the counts sit
     * where someone is already looking instead of in a row of stat tiles that
     * would push the columns below the fold.
     */
    summary(): string {
      if (!this.tasks.length) {
        return 'Nothing on the board yet'
      }

      const parts = [`${this.tasks.length} ${this.tasks.length === 1 ? 'task' : 'tasks'}`]

      if (this.overdueCount) {
        parts.push(`${this.overdueCount} overdue`)
      }

      return parts.join(' · ')
    },
  },
  mounted() {
    this.fetch({open: undefined})
  },
  methods: {
    onDragStart(task: Task, event: DragEvent) {
      this.dragging = task
      // Firefox will not start a drag without data set.
      event.dataTransfer?.setData('text/plain', String(task.id))
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
    },
    /**
     * A drag that ends anywhere other than a column — released over the page
     * chrome, or cancelled with Escape — never reaches onDrop. Without this the
     * board keeps `dragging` set and every column it would have refused stays
     * grayed out until the next drag starts.
     */
    onDragEnd() {
      this.dragging = null
    },
    async onDrop(status: TaskStatus, position: number) {
      const task = this.dragging
      this.dragging = null
      if (!task || task.status === status) return

      await this.move(task, status, position)
    },
  },
})
</script>

<template>
  <v-container fluid>
    <AppPageHeader
      :back-to="$routeTo(ROUTES.TASKS)"
      :subtitle="summary"
      title="Board"
    >
      <template #actions>
        <v-btn
          aria-label="Refresh the board"
          icon="refresh"
          :loading="loading"
          size="small"
          variant="text"
          @click="fetch({open: undefined})"
        />
      </template>
    </AppPageHeader>

    <!-- The whole grid stays mounted while dragging. Swapping columns with
         v-if would tear out the element the pointer is over. -->
    <v-row>
      <v-col
        v-for="status in columns"
        :key="status"
        cols="12"
        md="3"
        sm="6"
      >
        <AppTaskColumn
          :dragging="dragging"
          :status="status"
          :tasks="byStatus(status)"
          @dragend="onDragEnd"
          @dragstart="onDragStart"
          @drop="onDrop"
        />
      </v-col>
    </v-row>
  </v-container>
</template>
