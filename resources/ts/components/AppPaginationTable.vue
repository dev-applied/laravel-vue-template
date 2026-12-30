<template>
  <v-data-table-server
    :class="{'app-pagination-table--striped': stripedRows}"
    :items="items"
    :items-length="pagination.total"
    :loading="loading"
    v-bind="{...$props, ...$attrs}"
    @update:options="onChange"
  >
    <template
      v-for="(_, name) in $slots"
      #[name]="slotData"
    >
      <!-- `slotData || {}` rather than `slotData`: a zero-argument slot
           (Vuetify's no-data, loading, top, bottom, ...) forwards `undefined`,
           and Vue's guardReactiveProps turns that into null. renderSlot only
           defaults props for `undefined`, so null reaches `props.key` and
           throws — blanking the entire page, not just the slot. -->
      <slot
        :name="name"
        v-bind="slotData || {}"
      />
    </template>
    <template
      v-if="errorMsg"
      #body
    >
      <div class="d-flex">
        <v-alert
          class="mt-4 mx-auto"
          icon="cancel"
          type="error"
        >
          {{ errorMsg }}
        </v-alert>
      </div>
    </template>
    <template
      v-if="!$slots.loading"
      #loading
    >
      <v-skeleton-loader :type="`table-row@${itemsPerPage}`" />
    </template>
  </v-data-table-server>
</template>

<script lang="ts">
import {VDataTableServer} from "vuetify/components/VDataTable"
import {type PropType} from "vue"
import clonedeep from "lodash.clonedeep"

const VDataTableServerProps = clonedeep(VDataTableServer.props)
delete VDataTableServerProps.itemsLength
delete VDataTableServerProps.items
delete VDataTableServerProps.loading
delete VDataTableServerProps.class
delete VDataTableServerProps._as


export const AppPaginationTableProps = {
  itemsPerPage: {
    type: Number,
    default: 10
  },
  itemsPerPageOptions: {
    type: Array as PropType<number[]>,
    default: () => [10, 25, 50, 100, 200]
  },
  endpoint: {
    type: String as PropType<string>,
    required: true,
  },
  filters: {
    type: Object as PropType<Record<string, any>>,
    default: () => ({})
  },
  method: {
    type: String as PropType<"POST" | "GET" | "PUT" | "PATCH">,
    default: "GET"
  },
  stripedRows: {
    type: Boolean,
    default: false
  },
  static: {
    type: Boolean,
    default: false
  }
}
</script>
<script lang="ts" setup>
import {computed, ref, toRefs, toValue, watch, watchEffect} from "vue"
import usePaginationData from "@/composables/usePaginationData"
import cloneDeep from "lodash.clonedeep"
import {useDebounceFn} from "@vueuse/core"

defineOptions({
  inheritAttrs: false
})

const props = defineProps(AppPaginationTableProps)
const items = ref<any[]>([])
const errorMsg = ref<string | undefined>(undefined)
const loading = ref<boolean>(false)
const {filters, method} = toRefs(props)
// `endpoint` is declared `required: true`, but the props come from a plain
// object literal rather than defineProps<T>(), so vue-tsc never sees that
// requiredness and infers `string | undefined`.
const endpoint = computed(() => props.endpoint as string)

const {pagination, loadData, setPagination} = usePaginationData(endpoint, filters, method)

watchEffect(() => {
  if (props.static) {
    setPagination({
      itemsPerPage: -1
    })
  } else {
    setPagination({
      itemsPerPage: props.itemsPerPage
    })
  }
})

const debounceReload = useDebounceFn(() => {
  reload().then()
}, 1000)

let oldFilters = cloneDeep(toValue(props?.filters))
watch(() => props?.filters, (newValue: any) => {
  newValue = toValue(newValue)

  if (JSON.stringify(newValue) === JSON.stringify(oldFilters)) {
    return
  }
  if (newValue?.search !== oldFilters?.search) {
    debounceReload().then()
  } else {
    reload().then()
  }
  oldFilters = cloneDeep(newValue)
}, {deep: true})

/**
 * `resetPage` is honoured, not ignored. AppTable has always called
 * `reload(resetPage)`, but this took no arguments and unconditionally reset to
 * page 1 — so `reload(false)`, which exists to refresh a row in place, jumped
 * the user back to the first page every time.
 */
async function reload(resetPage = true) {
  if (resetPage) setPagination({page: 1})
  loading.value = true
  const {data, status, error} = await loadData()
  loading.value = false
  if (status === "canceled") {
    return
  }
  errorMsg.value = error
  items.value = data
}

defineExpose({
  reload
})

async function onChange(options: { itemsPerPage: number, page: number, sortBy: Record<string, any> }) {
  setPagination(options)
  loading.value = true
  const {data, status, error} = await loadData()
  loading.value = false
  if (status === "canceled") {
    return
  }
  errorMsg.value = error
  items.value = data
}
</script>

<style lang="scss" scoped>
.app-pagination-table {
  &--striped {
    // Theme tokens, not black: a fixed black tint vanishes on a dark theme.
    :deep(tbody tr:nth-of-type(odd)) {
      background-color: rgba(var(--v-theme-on-surface), .05);
    }

    :deep(tbody tr) {
      &:hover {
        background-color: rgba(var(--v-theme-on-surface), .1);
      }
    }
  }
}
</style>
