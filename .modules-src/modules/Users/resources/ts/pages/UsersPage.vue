<template>
  <v-container>
    <AppPageHeader title="Users">
      <template #actions>
        <v-btn
          v-if="forbidden === false"
          color="primary"
          prepend-icon="person_add"
          @click="add"
        >
          New User
        </v-btn>
      </template>
    </AppPageHeader>

    <!-- Someone without manage-users who opens /users directly sees a no-access
         state instead of New User, the filters, and a table showing the raw
         "This action is unauthorized." -->
    <AppEmptyState
      v-if="forbidden"
      icon="lock"
      title="You cannot manage users"
      description="Ask an administrator for access."
    />

    <template v-if="forbidden === false">
      <v-card class="mb-4">
        <v-card-text class="d-flex ga-3 flex-wrap align-center">
          <v-text-field
            v-model="filters.search"
            clearable
            density="comfortable"
            hide-details
            label="Search name or email"
            max-width="320"
            min-width="220"
            prepend-inner-icon="search"
          />
          <v-select
            v-model="filters.status"
            density="comfortable"
            hide-details
            :items="statuses"
            label="Status"
            max-width="200"
            min-width="160"
          />
        </v-card-text>
      </v-card>

      <app-pagination-table
        ref="table"
        endpoint="manage/users"
        :filters="filters"
        :headers="headers"
        :items-per-page="25"
        mobile-breakpoint="sm"
        striped-rows
      >
        <template #[`item.name`]="{ item }">
          <div class="d-flex align-center ga-3">
            <v-avatar
              :color="item.isActive ? 'primary' : 'surface-variant'"
              size="32"
              variant="tonal"
            >
              <v-icon
                :icon="item.isActive ? 'person' : 'person_off'"
                size="18"
              />
            </v-avatar>
            <div>
              <div>{{ item.name }}</div>
              <div class="text-body-small text-medium-emphasis">
                {{ item.email }}
              </div>
            </div>
          </div>
        </template>

        <template #[`item.status`]="{ item }">
          <v-chip
            :color="item.isActive ? 'success' : 'warning'"
            size="small"
          >
            {{ item.isActive ? 'Active' : 'Deactivated' }}
          </v-chip>
          <v-chip
            v-if="!item.emailVerified"
            class="ml-1"
            size="small"
            variant="tonal"
          >
            Unverified
          </v-chip>
        </template>

        <template #[`item.lastLoginAt`]="{ item }">
          <app-time-ago
            v-if="item.lastLoginAt"
            :value="item.lastLoginAt"
          />
          <span
            v-else
            class="text-medium-emphasis"
          >Never</span>
        </template>

        <template #[`item.actions`]="{ item }">
          <!-- flex-nowrap: three small buttons overflow the actions column at its
               natural width and the third wraps onto a second line, which grows
               the row and reads as a layout bug. -->
          <div class="d-flex justify-end flex-nowrap ga-1">
            <v-btn
              icon="edit"
              aria-label="Edit user"
              size="small"
              title="Edit"
              variant="text"
              @click.stop="edit(item)"
            />
            <!--
              Hidden on the viewer's own row rather than offered and then refused
              with a 422. The server enforces both guards regardless.
            -->
            <v-btn
              v-if="!item.isSelf"
              :icon="item.isActive ? 'person_off' : 'how_to_reg'"
              :aria-label="item.isActive ? 'Deactivate user' : 'Reactivate user'"
              size="small"
              :title="item.isActive ? 'Deactivate' : 'Reactivate'"
              variant="text"
              @click.stop="toggleActive(item)"
            />
            <v-btn
              v-if="!item.isSelf"
              color="error"
              icon="delete"
              aria-label="Delete user"
              size="small"
              title="Delete"
              variant="text"
              @click.stop="destroy(item)"
            />
          </div>
        </template>

        <template #no-data>
          <app-empty-state
            description="Nobody matches those filters."
            icon="group"
            title="No users"
          />
        </template>
      </app-pagination-table>
    </template>

    <user-form-dialog
      v-model="dialog"
      :user="editing"
      @saved="onSaved"
    />
  </v-container>
</template>

<script lang="ts">
import AppPageHeader from "@/components/AppPageHeader.vue"
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppPaginationTable from "@/components/AppPaginationTable.vue"
import AppTimeAgo from "@/components/AppTimeAgo.vue"
import UserFormDialog from "@modules/Users/resources/ts/components/UserFormDialog.vue"
import useUsers, {type ManagedUser} from "@modules/Users/resources/ts/composables/useUsers"

export default defineComponent({
  name: "UsersPage",
  components: {AppPageHeader, AppEmptyState, AppPaginationTable, AppTimeAgo, UserFormDialog},
  setup() {
    return useUsers()
  },
  data() {
    return {
      // `status: null` rather than omitted: AppPaginationTable diffs the filter
      // object by JSON, and a key appearing for the first time on selection
      // reads as a change either way — but a stable shape keeps the diff honest.
      filters: {search: '', status: null as string | null},
      dialog: false,
      editing: null as ManagedUser | null,
      // Whether this user may manage users, from a one-row probe on load. null
      // until it answers, so nothing flashes for someone who is refused.
      forbidden: null as boolean | null,
      statuses: [
        {title: 'All', value: null},
        {title: 'Active', value: 'active'},
        {title: 'Deactivated', value: 'deactivated'},
      ],
      headers: [
        {title: 'User', key: 'name', sortable: false},
        {title: 'Status', key: 'status', sortable: false},
        {title: 'Last seen', key: 'lastLoginAt', sortable: false},
        {title: '', key: 'actions', sortable: false, align: 'end' as const, width: 170, nowrap: true},
      ],
    }
  },
  async created() {
    // AppPaginationTable shows a refusal as raw server text and has no error
    // event, so ask once here.
    const response = await this.$http.get("manage/users", {params: {itemsPerPage: 1}}).catch((e: any) => e)
    this.forbidden = response.status === 403
  },
  methods: {
    reload() {
      (this.$refs.table as InstanceType<typeof AppPaginationTable>)?.reload()
    },
    add() {
      this.editing = null
      this.dialog = true
    },
    edit(user: ManagedUser) {
      this.editing = user
      this.dialog = true
    },
    onSaved() {
      this.dialog = false
      this.reload()
    },
    async toggleActive(user: ManagedUser) {
      if (user.isActive && !await this.$confirm(
        'Deactivate user?',
        `${user.name} will be signed out everywhere and will not be able to sign back in.`,
        "warning",
        {buttonTrueText: "Deactivate", buttonFalseText: "Cancel", buttonTrueColor: "warning"},
      )) return

      if (await this.setActive(user, !user.isActive)) this.reload()
    },
    async destroy(user: ManagedUser) {
      if (!await this.$confirm(
        'Delete user?',
        `${user.name} will be removed permanently. Deactivating instead keeps their history.`,
        "error",
        {buttonTrueText: "Delete", buttonFalseText: "Cancel", buttonTrueColor: "error"},
      )) return

      if (await this.remove(user)) this.reload()
    },
  },
})
</script>
