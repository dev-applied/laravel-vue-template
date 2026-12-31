<script lang="ts">
import AppPageHeader from "@/components/AppPageHeader.vue"
import {defineComponent} from "vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppSelect from "@/components/fields/AppSelect.vue"
import type {AuditEntry} from "@modules/AuditLog/resources/ts/components/AuditTrail.vue"

/** Project-wide trail. Gated server-side by the project's viewAuditLog gate. */
export default defineComponent({
  name: "AuditLogPage",
  components: {AppPageHeader, AppTimeAgo, AppEmptyState, AppSelect},
  data() {
    return {
      entries: [] as AuditEntry[],
      loading: false,
      // null until the first load answers, so the filter does not flash.
      forbidden: null as boolean | null,
      filters: {event: null as string | null},
      events: [
        {title: "All events", value: null},
        {title: "Created", value: "created"},
        {title: "Updated", value: "updated"},
        {title: "Deleted", value: "deleted"},
        {title: "Restored", value: "restored"},
      ],
    }
  },
  async created() {
    await this.load()
  },
  methods: {
    async load() {
      this.loading = true
      const response = await this.$http
        .get("/audit-logs", {params: {event: this.filters.event ?? undefined}})
        .catch(e => e)
      this.loading = false
      // A 403 means this user may not see the page. Say so instead of
      // showing "nothing here yet" under an "unauthorized" toast.
      this.forbidden = response.status === 403
      if (this.forbidden) return
      if (this.$error(response.status, response.data?.message)) return

      this.entries = response.data.data
    },
    eventColor(event: string): string {
      return {created: "success", updated: "info", deleted: "error", restored: "warning"}[event] ?? "default"
    },
    summarise(entry: AuditEntry): string {
      if (!entry.changes.length) return "—"

      return entry.changes.map(c => c.field).join(", ")
    },
  },
})
</script>

<template>
  <v-container>
    <AppPageHeader title="Audit log" />

    <div
      v-if="forbidden === false"
      class="module-filters"
    >
      <AppSelect
        v-model="filters.event"
        class="module-field"
        density="compact"
        hide-details
        :items="events"
        label="Event"
        @update:model-value="load"
      />
    </div>

    <v-card :loading="loading">
      <v-table v-if="entries.length">
        <thead>
          <tr>
            <th>Event</th>
            <th>Subject</th>
            <th>Fields</th>
            <th>By</th>
            <th>When</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="entry in entries"
            :key="entry.id"
          >
            <td>
              <v-chip
                :color="eventColor(entry.event)"
                size="small"
                label
              >
                {{ entry.event }}
              </v-chip>
            </td>
            <td>{{ entry.subject.type }} #{{ entry.subject.id }}</td>
            <td class="text-body-small">
              {{ summarise(entry) }}
            </td>
            <td>{{ entry.user?.name ?? "system" }}</td>
            <td><AppTimeAgo :value="entry.createdAt" /></td>
          </tr>
        </tbody>
      </v-table>

      <AppEmptyState
        v-else-if="!loading && forbidden"
        icon="lock"
        title="You cannot read the audit log"
        description="Ask an administrator for access."
      />
      <!-- For developers: a model records changes once it uses the Auditable
           trait. Users are told what will appear, not how to wire it. -->
      <AppEmptyState
        v-else-if="!loading"
        icon="history"
        title="Nothing recorded yet"
        description="Changes people make to records will show up here."
      />
    </v-card>
  </v-container>
</template>

<style scoped lang="scss">
/* Filters are controls, not content, so they sit in a recessed strip rather
   than a card. They were briefly inside AppPageHeader's #actions slot, which
   is a ms-auto button area — the fields flexed and wrapped into a narrow
   column stacked down the right-hand side of the page. */
.module-filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--v-module-gutter, 16px);
  padding: calc(var(--v-module-gutter, 16px) * 0.75) var(--v-module-gutter, 16px);
  margin-bottom: var(--v-module-gutter, 16px);
  border-radius: var(--v-module-card-radius, 12px);
  background: rgba(var(--v-theme-on-surface), var(--v-module-surface-sunken, 0.04));
}

/* Filter and toolbar fields. These were pinned to magic pixel widths — 170px
   here, 260px there — chosen against one screen and wrong at every breakpoint
   they were not measured at. They now grow into whatever space there is and
   stop at a readable maximum. */
.module-field {
  flex: 1 1 12rem;
  max-width: 18rem;
}
</style>
