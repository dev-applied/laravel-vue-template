<script lang="ts">
import AppPageHeader from "@/components/AppPageHeader.vue"
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import AppSelect from "@/components/fields/AppSelect.vue"
import AppTextField from "@/components/fields/AppTextField.vue"

interface Ticket {
  id: number, reference: string, name: string, email: string, subject: string,
  status: string, priority: string, isSpam: boolean,
  assignee?: {id: number, name: string} | null, createdAt: string
}

export default defineComponent({
  name: "TicketsPage",
  components: {AppPageHeader, AppEmptyState, AppTimeAgo, AppSelect, AppTextField},
  data() {
    return {
      tickets: [] as Ticket[],
      loading: false,
      filters: {status: null as string | null, search: "", include_spam: false},
      statuses: [
        {title: "All statuses", value: null},
        {title: "Open", value: "open"},
        {title: "Pending", value: "pending"},
        {title: "Resolved", value: "resolved"},
        {title: "Closed", value: "closed"},
      ],
    }
  },
  async created() {
    await this.load()
  },
  methods: {
    async load() {
      this.loading = true
      const response = await this.$http.get("/support/tickets", {
        params: {
          status:       this.filters.status ?? undefined,
          search:       this.filters.search || undefined,
          include_spam: this.filters.include_spam ? 1 : undefined,
        },
      }).catch(e => e)
      this.loading = false
      if (this.$error(response.status, response.data?.message)) return

      this.tickets = response.data.data
    },
    statusColor(status: string): string {
      return {open: "info", pending: "warning", resolved: "success", closed: "default"}[status] ?? "default"
    },
    priorityColor(priority: string): string {
      return {low: "default", normal: "info", high: "warning", urgent: "error"}[priority] ?? "default"
    },
  },
})
</script>

<template>
  <v-container>
    <AppPageHeader title="Support queue" />

    <v-card class="mb-4">
      <v-card-text class="d-flex ga-3 flex-wrap align-center">
        <AppSelect
          v-model="filters.status"
          class="module-field"
          :items="statuses"
          label="Status"
          density="compact"
          hide-details
          @update:model-value="load"
        />
        <AppTextField
          v-model="filters.search"
          class="module-field"
          label="Search subject, email or reference"
          density="compact"
          hide-details
          @keyup.enter="load"
        />
        <v-checkbox
          v-model="filters.include_spam"
          label="Include spam"
          density="compact"
          hide-details
          @update:model-value="load"
        />
      </v-card-text>
    </v-card>

    <v-card :loading="loading">
      <v-table v-if="tickets.length">
        <thead>
          <tr>
            <th>Ref</th>
            <th>Subject</th>
            <th>From</th>
            <th>Status</th>
            <th>Priority</th>
            <th>Assignee</th>
            <th>Received</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="ticket in tickets"
            :key="ticket.id"
            class="module-clickable"
            @click="$router.push($routeTo(ROUTES.TICKET, {id: ticket.id}))"
          >
            <td class="font-weight-medium">
              {{ ticket.reference }}
            </td>
            <td>
              {{ ticket.subject }}
              <v-chip
                v-if="ticket.isSpam"
                size="x-small"
                color="error"
                label
                class="ml-1"
              >
                spam
              </v-chip>
            </td>
            <td class="text-body-small">
              {{ ticket.email }}
            </td>
            <td>
              <v-chip
                :color="statusColor(ticket.status)"
                size="small"
                label
              >
                {{ ticket.status }}
              </v-chip>
            </td>
            <td>
              <v-chip
                :color="priorityColor(ticket.priority)"
                size="small"
                label
              >
                {{ ticket.priority }}
              </v-chip>
            </td>
            <td>{{ ticket.assignee?.name ?? "—" }}</td>
            <td><AppTimeAgo :value="ticket.createdAt" /></td>
          </tr>
        </tbody>
      </v-table>

      <AppEmptyState
        v-else-if="!loading"
        icon="support_agent"
        title="Nothing in the queue"
        description="Submissions from the contact form land here."
      />
    </v-card>
  </v-container>
</template>

<style scoped lang="scss">
/* Filter and toolbar fields. These were pinned to magic pixel widths — 170px
   here, 260px there — chosen against one screen and wrong at every breakpoint
   they were not measured at. They now grow into whatever space there is and
   stop at a readable maximum. */
.module-field {
  flex: 1 1 12rem;
  max-width: 18rem;
}

.module-clickable {
  cursor: pointer;
}
</style>
