<script lang="ts">
import AppStatusBadge from "@/components/AppStatusBadge.vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import dayjs from "@/utils/dayjs"
import AppSelect from "@/components/fields/AppSelect.vue"
import AnnouncementFormDialog from "@modules/Announcements/resources/ts/components/AnnouncementFormDialog.vue"
import type {Announcement} from "@modules/Announcements/resources/ts/composables/useAnnouncements"

export default defineComponent({
  name: "AnnouncementsPage",
  components: {AppStatusBadge, AppPageHeader, AppEmptyState, AppTimeAgo, AppSelect, AnnouncementFormDialog},
  data() {
    return {
      // Announcement lifecycle as a MEANING. `live` is the only one that is
      // actually doing anything, so it is the only one colored as such.
      STATE_MAP: {
        draft:     {color: "",        icon: "edit_note",     label: "Draft"},
        scheduled: {color: "info",    icon: "schedule",      label: "Scheduled"},
        live:      {color: "success", icon: "campaign",      label: "Live"},
        expired:   {color: "warning", icon: "history_toggle_off", label: "Expired"},
      },
      announcements: [] as Announcement[],
      loading:  false,
      saving:   false,
      // null until the first load answers, so New and the filter do not flash
      // for someone who turns out to be refused.
      forbidden: null as boolean | null,
      dialog:   false,
      editing:  null as Announcement | null,
      status:   null as string | null,
      statuses: [
        {title: "All", value: null},
        {title: "Live", value: "live"},
        {title: "Draft", value: "draft"},
        {title: "Scheduled", value: "scheduled"},
        {title: "Expired", value: "expired"},
      ],
    }
  },
  async created() {
    await this.load()
  },
  methods: {
    // The calendar date, not "in 2 days": a start three calendar days away
    // read as "starts in 2 days", and the real date only showed on hover.
    formatDay(date: string): string {
      return dayjs(date).format("MMM D, YYYY")
    },
    isFuture(date: string): boolean {
      return new Date(date) > new Date()
    },
    async load() {
      this.loading = true
      const response = await this.$http.get("/announcements", {
        params: {status: this.status ?? undefined},
      }).catch(e => e)
      this.loading = false
      // A 403 means this user may not manage announcements. Say so instead of
      // "No announcements yet" under an "unauthorized" toast.
      this.forbidden = response.status === 403
      if (this.forbidden) return
      if (this.$error(response.status, response.data?.message)) return

      this.announcements = response.data.data
    },
    create() {
      this.editing = null
      this.dialog = true
    },
    edit(announcement: Announcement) {
      this.editing = announcement
      this.dialog = true
    },
    async saved() {
      this.dialog = false
      await this.load()
    },
    async togglePublish(announcement: Announcement) {
      const action = announcement.publishedAt ? "unpublish" : "publish"
      this.saving = true
      const response = await this.$http.post(`/announcements/${announcement.id}/${action}`).catch(e => e)
      this.saving = false
      if (this.$error(response.status, response.data?.message)) return

      await this.load()
    },
    async remove(announcement: Announcement) {
      // Deleting drops every dismissal row with it — worth a confirm.
      if (!await this.$confirm("Delete announcement?", `"${announcement.title}" will be removed for everyone.`, "error", {buttonTrueText: "Delete", buttonFalseText: "Cancel", buttonTrueColor: "error"})) return

      const response = await this.$http.delete(`/announcements/${announcement.id}`).catch(e => e)
      if (this.$error(response.status, response.data?.message)) return

      await this.load()
    },
    /**
     * The lifecycle state as a KEY rather than a {text, color} pair. The colors
     * moved into STATE_MAP, so a project re-branding its theme re-colors these
     * without editing this method.
     */
    state(announcement: Announcement): string {
      if (!announcement.publishedAt) return "draft"
      if (announcement.isLive) return "live"
      if (announcement.startsAt && new Date(announcement.startsAt) > new Date()) {
        return "scheduled"
      }
      return "expired"
    },
  },
})
</script>

<template>
  <v-container>
    <AppPageHeader title="Announcements">
      <template #actions>
        <v-btn
          v-if="forbidden === false"
          color="primary"
          prepend-icon="add"
          @click="create"
        >
          New announcement
        </v-btn>
      </template>
    </AppPageHeader>

    <v-card
      v-if="forbidden === false"
      class="mb-4"
    >
      <v-card-text>
        <AppSelect
          v-model="status"
          class="module-field"
          hide-details
          :items="statuses"
          label="Status"
          @update:model-value="load"
        />
      </v-card-text>
    </v-card>

    <v-card>
      <v-progress-linear
        v-show="loading || saving"
        indeterminate
      />

      <v-list
        v-if="announcements.length"
        lines="two"
      >
        <v-list-item
          v-for="announcement in announcements"
          :key="announcement.id"
          :title="announcement.title"
        >
          <template #subtitle>
            <div class="text-truncate">
              {{ announcement.body }}
            </div>
            <div class="text-body-small text-medium-emphasis">
              Created <AppTimeAgo :value="announcement.createdAt" />
              <!-- The start date was never shown, so a scheduled announcement
                   gave no hint of when it would go live. -->
              <template v-if="announcement.startsAt">
                · {{ isFuture(announcement.startsAt) ? 'starts' : 'started' }}
                {{ formatDay(announcement.startsAt) }}
              </template>
              <template v-if="announcement.endsAt">
                · ends {{ formatDay(announcement.endsAt) }}
              </template>
            </div>
          </template>
          <template #prepend>
            <v-avatar
              :color="announcement.level"
              variant="tonal"
            >
              <v-icon :icon="announcement.placement === 'modal' ? 'web_asset' : 'campaign'" />
            </v-avatar>
          </template>

          <template #append>
            <div class="d-flex align-center ga-2">
              <v-chip
                v-if="announcement.dismissalCount"
                density="comfortable"
                prepend-icon="visibility"
                size="small"
                variant="tonal"
              >
                {{ announcement.dismissalCount }}
              </v-chip>

              <AppStatusBadge
                :map="STATE_MAP"
                size="small"
                :value="state(announcement)"
              />

              <v-btn
                :icon="announcement.publishedAt ? 'visibility_off' : 'send'"
                :aria-label="announcement.publishedAt ? 'Unpublish announcement' : 'Publish announcement'"
                size="small"
                variant="text"
                @click="togglePublish(announcement)"
              />
              <v-btn
                icon="edit"
                aria-label="Edit announcement"
                size="small"
                variant="text"
                @click="edit(announcement)"
              />
              <v-btn
                color="error"
                icon="delete"
                aria-label="Delete announcement"
                size="small"
                variant="text"
                @click="remove(announcement)"
              />
            </div>
          </template>
        </v-list-item>
      </v-list>

      <AppEmptyState
        v-else-if="!loading && forbidden"
        icon="lock"
        title="You cannot manage announcements"
        description="Ask an administrator for access."
      />
      <AppEmptyState
        v-else-if="!loading"
        icon="campaign"
        description="Announcements appear as a banner or a modal until each person dismisses them."
        title="No announcements yet"
      />
    </v-card>

    <AnnouncementFormDialog
      v-model="dialog"
      :announcement="editing"
      @saved="saved"
    />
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
</style>
