<template>
  <v-container>
    <div class="d-flex align-center flex-wrap ga-2 mb-4">
      <h1 class="text-headline-large">
        Items
      </h1>
      <v-spacer />
      <!-- Only when the module is installed. `component :is` with a null
           resolves to nothing, so a project that removes Exports loses the
           button rather than getting a render error. -->
      <component
        :is="exportButton"
        v-if="exportButton"
        :filters="filters"
        source="items"
      />
      <v-btn
        color="primary"
        prepend-icon="add"
        @click="goCreate"
      >
        New Item
      </v-btn>
    </div>

    <ItemFilterBar
      v-model="filters"
      class="mb-4"
    />

    <!-- mobile-breakpoint: under 600px each row stacks its columns. As a
         table, Owner and the Edit and Delete buttons sat off the right edge
         of a phone with nothing showing it could scroll. -->
    <app-pagination-table
      ref="table"
      endpoint="items"
      :headers="headers"
      :filters="filters"
      :items-per-page="25"
      mobile-breakpoint="sm"
      striped-rows
      @click:row="onRowClick"
    >
      <template #[`item.status`]="{ item }">
        <v-chip
          :color="statusColor(item.status)"
          size="small"
        >
          {{ item.status }}
        </v-chip>
      </template>

      <template #[`item.due_date`]="{ item }">
        {{ formatDate(item.due_date) }}
      </template>

      <template #[`item.owner`]="{ item }">
        {{ item.owner?.full_name ?? '—' }}
      </template>

      <template #[`item.actions`]="{ item }">
        <!-- flex-nowrap: two small buttons are 40px each, which overflows the
             actions column once cell padding is taken off, so the second wraps
             onto a line of its own and doubles the row height. Same fix as
             modules/Users/resources/ts/pages/UsersPage.vue. -->
        <div class="d-flex justify-end flex-nowrap ga-1">
          <!-- Only actions ItemPolicy allows. A row click still opens the item,
               read-only for someone who cannot edit it. -->
          <v-btn
            v-if="item.can?.update"
            icon="edit"
            :aria-label="`Edit ${item.name}`"
            variant="text"
            size="small"
            @click.stop="goEdit(item.id)"
          />
          <v-btn
            v-if="item.can?.delete"
            icon="delete"
            :aria-label="`Delete ${item.name}`"
            variant="text"
            size="small"
            color="error"
            @click.stop="confirmDelete(item)"
          />
        </div>
      </template>
    </app-pagination-table>
  </v-container>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, markRaw } from "vue"
import ItemFilterBar from "./_components/ItemFilterBar.vue"
import AppPaginationTable from "@/components/AppPaginationTable.vue"
import dayjs from "@/utils/dayjs"

// import.meta.glob, not a static import: modules/Exports may not be installed,
// and a static path to a missing file fails the whole Vite build rather than
// just this page. Same idiom LoginPage uses for SsoButtons.
const exportGlob = import.meta.glob("/modules/Exports/resources/ts/components/AppExportButton.vue")

// The list's filters outlive a trip to an item and back. They lived only in
// this page's data, so opening an item and saving it returned to an unfiltered
// list with an empty search box. Per tab, so two tabs keep separate filters.
const FILTERS_KEY = "items.list.filters"
const defaultFilters = () => ({search: "", status: null as string | null, owner_id: null as number | null})
const savedFilters = (): ReturnType<typeof defaultFilters> => {
  try {
    return {...defaultFilters(), ...JSON.parse(sessionStorage.getItem(FILTERS_KEY) ?? "{}")}
  } catch {
    return defaultFilters()
  }
}
const exportPath = "/modules/Exports/resources/ts/components/AppExportButton.vue"

export default defineComponent({
  components: { ItemFilterBar, AppPaginationTable },
  data() {
    return {
      // markRaw: a component object stored in data() gets made reactive, which
      // Vue warns about at runtime — it deep-proxies the whole component
      // definition for no benefit, since it never changes after load.
      exportButton: exportGlob[exportPath] ? markRaw(defineAsyncComponent(exportGlob[exportPath] as never)) : null,
      filters: savedFilters(),
      headers: [
        { title: "Name",     key: "name",     sortable: true },
        { title: "Status",   key: "status",   sortable: false },
        { title: "Priority", key: "priority", sortable: true },
        { title: "Due",      key: "due_date", sortable: true },
        { title: "Owner",    key: "owner",    sortable: false },
        { title: "",         key: "actions",  sortable: false, align: "end" as const, width: 120, nowrap: true },
      ],
    }
  },
  watch: {
    filters: {
      deep: true,
      handler(filters) {
        sessionStorage.setItem(FILTERS_KEY, JSON.stringify(filters))
      },
    },
  },
  methods: {
    statusColor(status: string): string {
      return ({ active: "success", archived: "grey", draft: "warning" } as Record<string, string>)[status] ?? "grey"
    },
    formatDate(date: string | null): string {
      return date ? dayjs(date).format("MMM D, YYYY") : "—"
    },
    goCreate() {
      this.$router.push(this.$routeTo(this.ROUTES.ITEMS_CREATE))
    },
    goEdit(id: number) {
      // Route params are strings; passing a number relied on the router
      // stringifying it, which the param type does not promise.
      this.$router.push(this.$routeTo(this.ROUTES.ITEMS_EDIT, {id: String(id)}))
    },
    onRowClick(_event: PointerEvent, { item }: { item: { id: number } }) {
      this.goEdit(item.id)
    },
    async confirmDelete(item: { id: number; name: string }) {
      const ok = await this.$confirm(
        "Delete item?",
        // Not "This can be undone": no screen offers an undo, and "archived"
        // read as the Archived status, which a deleted item never gets.
        `"${item.name}" will be removed from the list.`,
        "error",
        { buttonTrueText: "Delete", buttonFalseText: "Cancel", buttonTrueColor: "error" },
      )
      if (!ok) return
      await this.$http.delete(`/items/${item.id}`).catch(e => e)
      // AppPaginationTable.reload() is exposed via defineExpose; using a ref
      // is more reliable than mutating filters, which short-circuits when the
      // values are identical (deep-equal watcher in AppPaginationTable).
      const table = this.$refs.table as { reload?: () => Promise<void> } | undefined
      await table?.reload?.()
    },
  },
})
</script>

<style lang="scss" scoped></style>
