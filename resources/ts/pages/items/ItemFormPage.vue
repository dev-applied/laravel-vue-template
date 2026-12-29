<template>
  <v-container fluid>
    <div class="d-flex align-center mb-4">
      <v-btn
        icon="arrow_back"
        aria-label="Back to the item list"
        variant="text"
        @click="goBack"
      />
      <h1 class="text-headline-large ml-2">
        {{ isEdit ? (canEdit ? 'Edit Item' : 'Item') : 'New Item' }}
      </h1>
    </div>

    <v-card
      v-if="!loading"
      max-width="720"
      class="mx-auto"
    >
      <!-- ItemPolicy lets only the owner change an item. Someone else sees it
           read-only instead of a Save that always failed with a 403. -->
      <v-alert
        v-if="!canEdit"
        type="info"
        variant="tonal"
        class="ma-4 mb-0"
        text="Only this item's owner can change it."
      />
      <app-server-validation-form
        v-bind="canEdit ? {} : {readonly: true}"
        :endpoint="endpoint"
        :method="method"
        :data="form"
        :success-message="isEdit ? 'Item updated' : 'Item created'"
        @success="onSuccess"
      >
        <template #default="{ submit, loading: submitting, getErrors }">
          <v-card-text>
            <v-text-field
              v-model="form.name"
              label="Name"
              :error-messages="getErrors('name')"
              :rules="[rules.required()]"
            />

            <v-textarea
              v-model="form.description"
              label="Description"
              rows="3"
              auto-grow
              :error-messages="getErrors('description')"
            />

            <v-row>
              <v-col
                cols="12"
                md="6"
              >
                <v-select
                  v-model="form.status"
                  label="Status"
                  :items="statusOptions"
                  :error-messages="getErrors('status')"
                  :rules="[rules.required()]"
                />
              </v-col>
              <v-col
                cols="12"
                md="6"
              >
                <v-text-field
                  v-model.number="form.priority"
                  label="Priority (1-5)"
                  type="number"
                  min="1"
                  max="5"
                  :error-messages="getErrors('priority')"
                  :rules="[rules.required()]"
                />
              </v-col>
            </v-row>

            <v-row>
              <v-col
                cols="12"
                md="6"
              >
                <app-date-input
                  v-model="form.due_date"
                  label="Due date"
                  :error-messages="getErrors('due_date')"
                  :clearable="canEdit"
                />
              </v-col>
              <v-col
                cols="12"
                md="6"
              >
                <!-- Clearable only on a new item. On edit, an empty Owner keeps the
                     current owner (the server ignores it), so a clear button
                     that looked like "remove the owner" did nothing. -->
                <app-auto-complete
                  v-model="form.owner_id"
                  endpoint="users"
                  label="Owner"
                  :item-title="(u: any) => u.full_name"
                  :item-value="(u: any) => u.id"
                  :error-messages="getErrors('owner_id')"
                  :hint="!canEdit ? '' : isEdit ? 'Leave empty to keep the current owner.' : 'Leave empty to own it yourself.'"
                  :persistent-hint="canEdit"
                  :clearable="canEdit && !isEdit"
                />
              </v-col>
            </v-row>
          </v-card-text>

          <v-card-actions>
            <v-spacer />
            <v-btn
              :disabled="submitting"
              @click="goBack"
            >
              {{ canEdit ? 'Cancel' : 'Back' }}
            </v-btn>
            <v-btn
              v-if="canEdit"
              color="primary"
              :loading="submitting"
              @click="submit"
            >
              {{ isEdit ? 'Save' : 'Create' }}
            </v-btn>
          </v-card-actions>
        </template>
      </app-server-validation-form>
    </v-card>

    <!-- Pairs with the card's v-if="!loading". It used to sit after the
         checklist panel, so its v-else paired with that panel instead and the
         spinner ran forever on every new item and in every project without the
         Checklists module. -->
    <v-progress-circular
      v-else
      indeterminate
      class="d-block mx-auto mt-12"
    />

    <!-- Checklists attach to a SUBJECT, so the panel belongs on the screen that
         already shows that subject rather than on a page of its own. Only once
         the item exists — there is nothing to inspect before it is saved. -->
    <!-- Same width as the form card above it (it spanned the whole page), and
         read-only for someone who cannot change the item. -->
    <component
      :is="checklistPanel"
      v-if="checklistPanel && isEdit"
      subject-type="item"
      :subject-id="$route.params.id"
      :readonly="!canEdit"
      max-width="720"
      class="mt-6 mx-auto"
    />
  </v-container>
</template>

<script lang="ts">
import { defineAsyncComponent, defineComponent, markRaw } from "vue"
import validators from "@/mixins/validators"
import AppServerValidationForm from "@/components/AppServerValidationForm.vue"
import AppDateInput from "@/components/fields/AppDateInput.vue"
import AppAutoComplete from "@/components/fields/AppAutoComplete/AppAutoComplete.vue"

interface ItemForm {
  name:        string
  description: string
  status:      string
  priority:    number
  due_date:    string | null
  owner_id:    number | null
}

// For the unsaved-changes check. Empty string and null are the same "empty":
// the date field turns null into "" on blur without the user changing it. A
// date compares by its day alone, since the field emits "YYYY-MM-DD".
const snapshot = (form: ItemForm): string =>
  JSON.stringify(Object.fromEntries(Object.entries(form).map(([k, v]) => {
    if (v === "") return [k, null]

    return [k, k === "due_date" && typeof v === "string" ? v.slice(0, 10) : v]
  })))

const blankForm = (): ItemForm => ({
  name:        "",
  description: "",
  status:      "active",
  priority:    3,
  due_date:    null,
  owner_id:    null,
})

// modules/Checklists may not be installed, and a static path to a missing file
// fails the whole Vite build rather than just this page.
const checklistGlob = import.meta.glob("/modules/Checklists/resources/ts/components/AppChecklistPanel.vue")
const checklistPath = "/modules/Checklists/resources/ts/components/AppChecklistPanel.vue"

export default defineComponent({
  components: { AppServerValidationForm, AppDateInput, AppAutoComplete },
  mixins: [validators],
  async beforeRouteLeave() {
    if (!this.isDirty) return true

    return await this.$confirm(
      "Discard changes?",
      "Your changes to this item have not been saved.",
      "warning",
      { buttonTrueText: "Discard", buttonFalseText: "Keep editing", buttonTrueColor: "error" },
    )
  },
  data() {
    return {
      form:    blankForm(),
      loading: false,
      // From the item's `can.update`. A new item is always editable.
      canEdit: true,
      // The form as loaded or last saved. Leaving with anything different asks
      // first: Cancel, the side menu and Back used to discard edits silently.
      savedSnapshot: snapshot(blankForm()),
      // markRaw: a component object in data() is made reactive, which Vue warns
      // about and which deep-proxies a definition that never changes.
      checklistPanel: checklistGlob[checklistPath]
        ? markRaw(defineAsyncComponent(checklistGlob[checklistPath] as never))
        : null,
      statusOptions: [
        { title: "Draft",    value: "draft" },
        { title: "Active",   value: "active" },
        { title: "Archived", value: "archived" },
      ],
    }
  },
  computed: {
    isDirty(): boolean {
      return this.canEdit && snapshot(this.form) !== this.savedSnapshot
    },
    isEdit(): boolean {
      return !!this.$route.params.id
    },
    endpoint(): string {
      return this.isEdit ? `/items/${this.$route.params.id}` : "/items"
    },
    method(): string {
      return this.isEdit ? "patch" : "post"
    },
  },
  async mounted() {
    window.addEventListener("beforeunload", this.warnBeforeUnload)
    if (this.isEdit) {
      await this.loadItem()
    }
  },
  beforeUnmount() {
    window.removeEventListener("beforeunload", this.warnBeforeUnload)
  },
  methods: {
    async loadItem() {
      this.loading = true
      const { data } = await this.$http.get(`/items/${this.$route.params.id}`).catch(e => e)
      this.loading = false

      // `show` returns an ItemResource, and Laravel wraps a returned resource in
      // a `data` envelope — so the record is at `data.data`, not `data`. Reading
      // the envelope's own properties gave undefined for every field, and the
      // `??` fallbacks then filled the form with defaults, so opening an item
      // for editing silently showed a blank form and saving it wiped the record.
      const item = data?.data ?? data
      if (!item) return

      this.canEdit = item.can?.update ?? true

      this.form = {
        name:        item.name        ?? "",
        description: item.description ?? "",
        status:      item.status      ?? "active",
        priority:    item.priority    ?? 3,
        due_date:    item.due_date    ?? null,
        owner_id:    item.owner_id    ?? null,
      }
      this.savedSnapshot = snapshot(this.form)
    },
    // Closing or reloading the tab with unsaved changes gets the browser's own
    // "Leave site?" prompt.
    warnBeforeUnload(event: BeforeUnloadEvent) {
      if (this.isDirty) event.preventDefault()
    },
    onSuccess() {
      // Saved, so leaving is not losing anything.
      this.savedSnapshot = snapshot(this.form)
      this.$router.push(this.$routeTo(this.ROUTES.ITEMS_LIST))
    },
    goBack() {
      this.$router.push(this.$routeTo(this.ROUTES.ITEMS_LIST))
    },
  },
})
</script>

<style lang="scss" scoped></style>
