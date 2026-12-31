<script lang="ts">
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import AppPaginationTable from "@/components/AppPaginationTable.vue"
import AppStatusBadge from "@/components/AppStatusBadge.vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import {useMessageStore} from "@/stores/message"

interface FormRow {
  id: number, name: string, slug: string, is_published: boolean,
  is_public: boolean, closes_at: string | null, submissions_count: number,
  created_at: string
}

export default defineComponent({
  name: "FormsPage",
  components: {AppEmptyState, AppPageHeader, AppPaginationTable, AppStatusBadge, AppTimeAgo},
  data() {
    return {
      // Whether this user may manage forms, from a one-row probe on load. null
      // until it answers, so nothing flashes for someone who is refused.
      forbidden: null as boolean | null,
      STATUS_MAP: {
        draft:  {color: "",        icon: "edit_note",    label: "Draft"},
        closed: {color: "warning", icon: "event_busy",   label: "Closed"},
        live:   {color: "success", icon: "check_circle", label: "Live"},
        public: {color: "success", icon: "public",       label: "Live · public"},
      },
      headers: [
        {title: "Form",      key: "name",              sortable: true},
        {title: "Status",    key: "status",            sortable: false},
        {title: "Responses", key: "submissions_count", sortable: false},
        {title: "Created",   key: "created_at",        sortable: true},
        {title: "",          key: "actions",           sortable: false, align: "end" as const, width: 260, nowrap: true},
      ],
    }
  },
  async created() {
    // AppPaginationTable shows a refusal as raw server text and has no error
    // event, so ask once here.
    const response = await this.$http.get("/forms", {params: {itemsPerPage: 1}}).catch(e => e)
    this.forbidden = response.status === 403
  },
  methods: {
    async reload(resetPage = true) {
      await (this.$refs.table as InstanceType<typeof AppPaginationTable> | undefined)?.reload(resetPage)
    },
    async togglePublished(form: FormRow) {
      const response = await this.$http
        .put(`/forms/${form.id}`, {is_published: !form.is_published})
        .catch(e => e)
      if (this.$error(response.status, response.data?.message)) return

      useMessageStore().addSuccess({
        draft:  `“${form.name}” is unpublished. Nobody can open it.`,
        closed: `“${form.name}” is published, but its closing date has passed, so nobody can open it.`,
        live:   `“${form.name}” is published. People who are signed in can open it.`,
        public: `“${form.name}” is published. Anyone with the link can open it.`,
      }[this.status(response.data)])

      await this.reload(false)
    },
    async destroy(form: FormRow) {
      const warning = form.submissions_count
        ? `This will also delete ${this.responseCount(form)}.`
        : "This cannot be undone."

      if (!await this.$confirm(`Delete ${form.name}?`, warning, "error", {buttonTrueText: "Delete", buttonFalseText: "Cancel", buttonTrueColor: "error"})) return

      const response = await this.$http.delete(`/forms/${form.id}`).catch(e => e)
      if (this.$error(response.status, response.data?.message)) return

      useMessageStore().addSuccess(`“${form.name}” was deleted.`)

      await this.reload()
    },
    responseCount(form: FormRow): string {
      return `${form.submissions_count} ${form.submissions_count === 1 ? "response" : "responses"}`
    },
    status(form: FormRow): "draft" | "closed" | "live" | "public" {
      if (!form.is_published) return "draft"
      if (form.closes_at && new Date(form.closes_at) < new Date()) return "closed"
      return form.is_public ? "public" : "live"
    },
    isOpen(form: FormRow): boolean {
      return ["live", "public"].includes(this.status(form))
    },
    edit(form: FormRow) {
      this.$router.push(this.$routeTo(this.ROUTES.FORM_EDIT, {id: String(form.id)}))
    },
    onRowClick(_event: PointerEvent, {item}: {item: FormRow}) {
      this.edit(item)
    },
  },
})
</script>

<template>
  <v-container>
    <AppPageHeader title="Forms">
      <template
        v-if="forbidden === false"
        #actions
      >
        <v-btn
          color="primary"
          prepend-icon="add"
          :to="$routeTo(ROUTES.FORM_CREATE)"
        >
          New form
        </v-btn>
      </template>
    </AppPageHeader>

    <v-progress-circular
      v-if="forbidden === null"
      aria-label="Loading"
      class="d-block mx-auto mt-12"
      indeterminate
    />

    <v-card v-else-if="forbidden">
      <AppEmptyState
        icon="lock"
        title="You cannot manage forms"
        description="Ask an administrator for access."
      />
    </v-card>

    <!-- A paged table. It was a list of the first ten forms, and the eleventh
         could not be reached. Under 600px each row stacks its columns. -->
    <AppPaginationTable
      v-else
      ref="table"
      endpoint="forms"
      :headers="headers"
      :items-per-page="25"
      mobile-breakpoint="sm"
      @click:row="onRowClick"
    >
      <template #[`item.name`]="{item}">
        <div class="form-name">
          <div>{{ item.name }}</div>
          <div class="text-body-small text-medium-emphasis">
            /forms/{{ item.slug }}
          </div>
        </div>
      </template>

      <template #[`item.status`]="{item}">
        <AppStatusBadge
          :map="STATUS_MAP"
          :value="status(item)"
        />
      </template>

      <template #[`item.submissions_count`]="{item}">
        <v-btn
          :aria-label="`Read ${responseCount(item)} to ${item.name}`"
          prepend-icon="inbox"
          size="small"
          :to="$routeTo(ROUTES.FORM_RESPONSES, {id: String(item.id)})"
          variant="text"
          @click.stop
        >
          {{ item.submissions_count }}
        </v-btn>
      </template>

      <template #[`item.created_at`]="{item}">
        <AppTimeAgo :value="item.created_at" />
      </template>

      <template #[`item.actions`]="{item}">
        <div class="d-flex justify-end align-center flex-nowrap ga-1">
          <!-- Only for a form that opens. A draft's address is a "not available" page. -->
          <v-btn
            v-if="isOpen(item)"
            :aria-label="`Open ${item.name} in a new tab`"
            icon="open_in_new"
            size="small"
            target="_blank"
            title="Open"
            :to="$routeTo(ROUTES.FORM_FILL, {slug: item.slug})"
            variant="text"
            @click.stop
          />
          <v-btn
            :aria-label="`Edit ${item.name}`"
            icon="edit"
            size="small"
            title="Edit"
            :to="$routeTo(ROUTES.FORM_EDIT, {id: String(item.id)})"
            variant="text"
            @click.stop
          />
          <!-- In words. A paper plane and a crossed-out eye did not say which
               of the two a click would do. One width for both, or the icons
               beside it would not line up from row to row. -->
          <v-btn
            :aria-label="`${item.is_published ? 'Unpublish' : 'Publish'} ${item.name}`"
            size="small"
            variant="text"
            width="92"
            @click.stop="togglePublished(item)"
          >
            {{ item.is_published ? 'Unpublish' : 'Publish' }}
          </v-btn>
          <v-btn
            :aria-label="`Delete ${item.name}`"
            color="error"
            icon="delete_outline"
            size="small"
            title="Delete"
            variant="text"
            @click.stop="destroy(item)"
          />
        </div>
      </template>

      <template #no-data>
        <AppEmptyState
          description="Build one, publish it, and send people the link."
          icon="dynamic_form"
          title="No forms yet"
        >
          <template #actions>
            <v-btn
              color="primary"
              prepend-icon="add"
              :to="$routeTo(ROUTES.FORM_CREATE)"
              variant="flat"
            >
              New form
            </v-btn>
          </template>
        </AppEmptyState>
      </template>
    </AppPaginationTable>
  </v-container>
</template>

<style lang="scss" scoped>
.form-name {
  overflow-wrap: anywhere;
}
</style>
