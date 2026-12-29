<script lang="ts">
import {defineComponent} from "vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import AppSelect from "@/components/fields/AppSelect.vue"
import AppTextarea from "@/components/fields/AppTextarea.vue"
import {ROUTES} from "@modules/Support/resources/ts/routes"

interface Reply {id: number, body: string, isInternal: boolean, author: string | null, createdAt: string}
interface Ticket {
  id: number, reference: string, name: string, email: string, subject: string, body: string,
  status: string, priority: string, replies: Reply[], createdAt: string
}

export default defineComponent({
  name: "TicketPage",
  components: {AppPageHeader, AppTimeAgo, AppSelect, AppTextarea},
  props: {id: {type: [String, Number], required: true}},
  data() {
    return {
      ROUTES,
      ticket: null as Ticket | null,
      loading: false,
      reply: {body: "", is_internal: false},
      sending: false,
      statuses: ["open", "pending", "resolved", "closed"].map(s => ({title: s, value: s})),
      priorities: ["low", "normal", "high", "urgent"].map(p => ({title: p, value: p})),
    }
  },
  async created() {
    await this.load()
  },
  methods: {
    async load() {
      this.loading = true
      const response = await this.$http.get(`/support/tickets/${this.id}`).catch(e => e)
      this.loading = false
      if (this.$error(response.status, response.data?.message)) return

      this.ticket = response.data.ticket
    },
    async patch(payload: Record<string, unknown>) {
      const response = await this.$http.put(`/support/tickets/${this.id}`, payload).catch(e => e)
      if (this.$error(response.status, response.data?.message)) return

      await this.load()
    },
    async send() {
      if (!this.reply.body) return

      this.sending = true
      const response = await this.$http
        .post(`/support/tickets/${this.id}/replies`, this.reply)
        .catch(e => e)
      this.sending = false
      if (this.$error(response.status, response.data?.message)) return

      this.reply = {body: "", is_internal: false}
      await this.load()
    },
  },
})
</script>

<template>
  <v-container v-if="ticket">
    <!-- The reference was a chip wedged between the subject and a spacer. It
         is metadata about the ticket, not a status, so it reads better as the
         header subtitle — and that frees the row for a way back to the queue,
         which this page did not previously have. -->
    <AppPageHeader
      :back-to="$routeTo(ROUTES.TICKETS)"
      :subtitle="ticket.reference"
      :title="ticket.subject"
    />

    <!-- Status and priority CHANGE the ticket, so they are controls rather than
         page actions. They stay out of the header's actions slot, which is a
         button area that stacks fields into a narrow column. -->
    <div class="module-filters">
      <AppSelect
        class="module-field"
        density="compact"
        hide-details
        :items="statuses"
        label="Status"
        :model-value="ticket.status"
        @update:model-value="v => patch({status: v})"
      />
      <AppSelect
        class="module-field"
        density="compact"
        hide-details
        :items="priorities"
        label="Priority"
        :model-value="ticket.priority"
        @update:model-value="v => patch({priority: v})"
      />
    </div>

    <v-card class="mb-4">
      <v-card-subtitle class="pt-3">
        {{ ticket.name }} &lt;{{ ticket.email }}&gt; · <AppTimeAgo :value="ticket.createdAt" />
      </v-card-subtitle>
      <v-card-text class="module-preserve-breaks">
        {{ ticket.body }}
      </v-card-text>
    </v-card>

    <v-card
      v-for="entry in ticket.replies"
      :key="entry.id"
      class="mb-2"
      :color="entry.isInternal ? 'surface-variant' : undefined"
      variant="tonal"
    >
      <v-card-subtitle class="pt-3 d-flex align-center ga-2">
        <span>{{ entry.author ?? "system" }} · <AppTimeAgo :value="entry.createdAt" /></span>
        <v-chip
          v-if="entry.isInternal"
          size="x-small"
          label
        >
          internal note — not emailed
        </v-chip>
      </v-card-subtitle>
      <v-card-text class="module-preserve-breaks">
        {{ entry.body }}
      </v-card-text>
    </v-card>

    <v-card class="mt-4">
      <v-card-text>
        <AppTextarea
          v-model="reply.body"
          label="Reply"
          rows="4"
        />
        <v-checkbox
          v-model="reply.is_internal"
          label="Internal note (not emailed to the requester)"
          density="compact"
          hide-details
        />
      </v-card-text>
      <v-card-actions>
        <v-spacer />
        <v-btn
          color="primary"
          :loading="sending"
          :disabled="!reply.body"
          @click="send"
        >
          {{ reply.is_internal ? "Add note" : "Send reply" }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-container>

  <v-container v-else-if="loading">
    <v-progress-circular indeterminate />
  </v-container>
</template>

<style scoped lang="scss">
/* Per-record controls sit in a recessed strip, matching the filter strips
   elsewhere, rather than in the header's button area. */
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

/* Ticket bodies arrive as plain text with meaningful line breaks. */
.module-preserve-breaks {
  white-space: pre-wrap;
}
</style>
