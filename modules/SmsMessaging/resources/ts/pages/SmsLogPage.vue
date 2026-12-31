<script lang="ts">
import AppStatusBadge from "@/components/AppStatusBadge.vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"

interface SmsRow {
  id: number
  phone_number: string
  body: string
  status: string
  driver: string | null
  error: string | null
  created_at: string
}

export default defineComponent({
  name: "SmsLogPage",
  components: {AppStatusBadge, AppPageHeader, AppEmptyState, AppTimeAgo},
  data() {
    return {
      // Delivery outcome as a MEANING. Was a bare v-chip with a color
      // lookup, giving this module its own status vocabulary and no icon.
      STATUS_MAP: {
        accepted:   {color: "success", icon: "check_circle"},
        suppressed: {color: "warning", icon: "block"},
        failed:     {color: "error",   icon: "error"},
      },
      messages: [] as SmsRow[],
      loading: false,
      forbidden: false,
      status: null as string | null,
      search: "",
      statuses: [
        {title: "Accepted by the carrier", value: "accepted"},
        {title: "Suppressed (opted out)", value: "suppressed"},
        {title: "Failed", value: "failed"},
      ],
    }
  },
  async created() {
    await this.load()
  },
  methods: {
    async load() {
      this.loading = true
      const response = await this.$http.get("/sms/messages", {
        params: {status: this.status, phone_number: this.search || undefined},
      }).catch(e => e)
      this.loading = false

      // A 403 is handled here rather than falling through to the generic error
      // path, because the generic path leaves the page showing "Nothing sent
      // yet" — which tells the user there are no messages when the truth is
      // that they may not see them. Two very different statements.
      if (response.status === 403) {
        this.forbidden = true
        this.messages = []
        return
      }

      this.forbidden = false

      if (this.$error(response.status, response.data?.message)) return

      this.messages = response.data.data
    },
  },
})
</script>

<template>
  <v-container>
    <AppPageHeader title="SMS log">
      <!-- Filters and Refresh only for someone who may read the log. -->
      <template
        v-if="!forbidden"
        #actions
      >
        <v-btn
          prepend-icon="refresh"
          variant="text"
          @click="load"
        >
          Refresh
        </v-btn>
      </template>
    </AppPageHeader>

    <div
      v-if="!forbidden"
      class="module-filters"
    >
      <v-text-field
        v-model="search"
        aria-label="Filter by phone number"
        class="module-field"
        density="compact"
        hide-details
        placeholder="Phone number"
        prepend-inner-icon="search"
        @keyup.enter="load"
      />
      <v-select
        v-model="status"
        aria-label="Filter by status"
        class="module-field"
        clearable
        density="compact"
        hide-details
        :items="statuses"
        placeholder="Any status"
        @update:model-value="load"
      />
    </div>

    <v-card :loading="loading">
      <v-table v-if="messages.length">
        <thead>
          <tr>
            <th>To</th>
            <th>Message</th>
            <th>Status</th>
            <th>Driver</th>
            <th>When</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="row in messages"
            :key="row.id"
          >
            <td class="text-no-wrap">
              {{ row.phone_number }}
            </td>
            <td>
              {{ row.body }}
              <div
                v-if="row.error"
                class="text-body-small text-medium-emphasis"
              >
                {{ row.error }}
              </div>
            </td>
            <td>
              <AppStatusBadge
                :map="STATUS_MAP"
                size="small"
                :value="row.status"
              />
            </td>
            <td>{{ row.driver }}</td>
            <td><AppTimeAgo :value="row.created_at" /></td>
          </tr>
        </tbody>
      </v-table>

      <AppEmptyState
        v-else-if="!loading && forbidden"
        icon="lock"
        title="You cannot read the SMS log"
        description="It holds phone numbers and message bodies, so access is off by default. Ask an administrator for access."
      />

      <AppEmptyState
        v-else-if="!loading"
        icon="sms"
        title="Nothing sent yet"
        description="Messages appear here as soon as the app texts somebody — including the ones it refused to send."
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
