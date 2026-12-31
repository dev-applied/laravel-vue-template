<script lang="ts">
import {defineComponent} from "vue"
import AppCopyableField from "@/components/AppCopyableField.vue"
import AppDialog from "@/components/AppDialog.vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import AppServerValidationForm from "@/components/AppServerValidationForm.vue"
import AppDateInput from "@/components/fields/AppDateInput.vue"
import AppTextField from "@/components/fields/AppTextField.vue"
import AppTextarea from "@/components/fields/AppTextarea.vue"
import FormFieldEditor from "@modules/FormBuilder/resources/ts/components/FormFieldEditor.vue"
import FormPreview from "@modules/FormBuilder/resources/ts/components/FormPreview.vue"
import {closingInstant, toLocalDate} from "@modules/FormBuilder/resources/ts/utils/formDates"
import {
  blankField, brokenFields, errorGroups, fieldErrors, fieldsFromSchema, moveItem, removeField, schemaFromFields,
  type EditorField, type ErrorBag,
} from "@modules/FormBuilder/resources/ts/utils/formSchema"

const blankForm = () => ({
  name:            "",
  description:     "",
  success_message: "",
  is_published:    false,
  is_public:       false,
  closes_on:       null as string | null,
})

/** Creates a form, or edits the one in the address. */
export default defineComponent({
  name: "FormEditPage",
  components: {
    AppCopyableField, AppDateInput, AppDialog, AppEmptyState, AppPageHeader, AppServerValidationForm,
    AppTextField, AppTextarea, FormFieldEditor, FormPreview,
  },
  async beforeRouteLeave() {
    if (!this.isDirty) return true

    return await this.$confirm(
      "Discard changes?",
      "Your changes to this form have not been saved.",
      "warning",
      {buttonTrueText: "Discard", buttonFalseText: "Keep editing", buttonTrueColor: "error"},
    )
  },
  props: {
    // Absent on the New form page. ForceTypes turns the address's "12" into 12.
    id: {type: [Number, String], default: null},
  },
  data() {
    const first = blankField()

    return {
      form:   blankForm(),
      fields: [first] as EditorField[],
      // The rows whose settings are showing, by uid.
      open:   [first.uid] as string[],
      slug:           null as string | null,
      responses:      0,
      savedClosesAt:  null as string | null,
      // What the server has, to tell whether anything was edited.
      savedPayload:   "",
      loading:        true,
      // null until the server answers, so nothing flashes for someone refused.
      forbidden:      null as boolean | null,
      loadError:      null as string | null,
      previewing:     false,
      announcement:   "",
    }
  },
  computed: {
    isEdit(): boolean {
      return this.id !== null
    },
    endpoint(): string {
      return this.isEdit ? `/forms/${this.id}` : "/forms"
    },
    payload(): Record<string, unknown> {
      return {
        name:            this.form.name.trim(),
        description:     this.form.description.trim() || null,
        success_message: this.form.success_message.trim() || null,
        is_published:    this.form.is_published,
        is_public:       this.form.is_public,
        closes_at:       closingInstant(this.form.closes_on, this.savedClosesAt),
        schema:          schemaFromFields(this.fields),
      }
    },
    isDirty(): boolean {
      return this.savedPayload !== "" && JSON.stringify(this.payload) !== this.savedPayload
    },
    errorGroups(): string[][] {
      return errorGroups(this.fields)
    },
    link(): string | null {
      if (!this.slug) return null

      return new URL(
        this.$router.resolve(this.$routeTo(this.ROUTES.FORM_FILL, {slug: this.slug})).href,
        import.meta.env.VITE_APP_URL,
      ).href
    },
    // Beside the editor when there is room for both, behind a button otherwise.
    hasRoomForPreview(): boolean {
      return this.$vuetify.display.lgAndUp
    },
  },
  async created() {
    await this.load()
  },
  mounted() {
    window.addEventListener("beforeunload", this.warnBeforeUnload)
  },
  beforeUnmount() {
    window.removeEventListener("beforeunload", this.warnBeforeUnload)
  },
  methods: {
    fieldErrors,
    async load() {
      this.loading = true
      this.loadError = null
      // A new form has nothing to load, but someone who may not manage forms
      // has to find that out now, not from a failed Save.
      const response = await (this.isEdit
        ? this.$http.get(this.endpoint)
        : this.$http.get("/forms", {params: {itemsPerPage: 1}})
      ).catch(e => e)
      this.loading = false
      this.forbidden = response.status === 403
      if (this.forbidden) return
      if (this.$error(response.status, response.data?.message, false, false)) {
        this.loadError = response.data?.message ?? "Something went wrong."
        return
      }

      if (this.isEdit) this.fill(response.data)
      this.savedPayload = JSON.stringify(this.payload)
    },
    fill(form: any) {
      this.form = {
        name:            form.name,
        description:     form.description ?? "",
        success_message: form.success_message ?? "",
        is_published:    form.is_published,
        is_public:       form.is_public,
        closes_on:       toLocalDate(form.closes_at),
      }
      this.savedClosesAt = form.closes_at
      this.slug = form.slug
      this.responses = form.submissions_count ?? 0
      this.fields = fieldsFromSchema(form.schema)
      this.open = []
    },
    setOpen(field: EditorField, isOpen: boolean) {
      this.open = isOpen ? [...this.open, field.uid] : this.open.filter((uid) => uid !== field.uid)
    },
    addField() {
      const field = blankField()
      this.fields = [...this.fields, field]
      this.open = [...this.open, field.uid]
      this.focusIn(field.uid, ".field-editor__body input")
    },
    removeField(index: number) {
      const wasOnly = this.fields.length === 1
      this.announcement = `${this.fields[index].label || "Untitled field"} removed`
      this.fields = removeField(this.fields, index)

      const next = this.fields[Math.min(index, this.fields.length - 1)]
      if (wasOnly) this.setOpen(next, true)
      this.focusIn(next.uid, wasOnly ? ".field-editor__body input" : "button")
    },
    moveField(from: number, to: number) {
      const field = this.fields[from]
      this.fields = moveItem(this.fields, from, to)
      this.announcement = `${field.label || "Untitled field"} is now field ${to + 1} of ${this.fields.length}`
      // Moving a row in the page drops focus, and at either end the button just
      // pressed is switched off. The one that still works takes it.
      const atEnd = to === 0 ? "down" : to === this.fields.length - 1 ? "up" : null
      this.focusIn(field.uid, `[data-move=${atEnd ?? (to < from ? "up" : "down")}]`)
    },
    async focusIn(uid: string, selector: string) {
      await this.$nextTick()
      ;(this.$el as HTMLElement).querySelector<HTMLElement>(`[data-field="${uid}"] ${selector}`)?.focus()
    },
    // Opens every field with a problem, so the message is on screen and the
    // form can put focus on the first one.
    onError(bag: ErrorBag) {
      const broken = brokenFields(bag).map((i) => this.fields[i]?.uid).filter(Boolean)
      this.open = [...new Set([...this.open, ...broken])]
    },
    onSuccess() {
      // Saved, so leaving is not losing anything.
      this.savedPayload = JSON.stringify(this.payload)
      this.goBack()
    },
    goBack() {
      this.$router.push(this.$routeTo(this.ROUTES.FORMS))
    },
    warnBeforeUnload(event: BeforeUnloadEvent) {
      if (this.isDirty) event.preventDefault()
    },
  },
})
</script>

<template>
  <v-container fluid>
    <AppPageHeader
      :back-to="$routeTo(ROUTES.FORMS)"
      :title="isEdit ? 'Edit form' : 'New form'"
    >
      <template
        v-if="!loading && !forbidden && !loadError"
        #actions
      >
        <v-btn
          v-if="!hasRoomForPreview"
          prepend-icon="visibility"
          variant="text"
          @click="previewing = true"
        >
          Preview
        </v-btn>
        <v-btn
          v-if="isEdit"
          prepend-icon="inbox"
          :to="$routeTo(ROUTES.FORM_RESPONSES, {id: String(id)})"
          variant="text"
        >
          Responses ({{ responses }})
        </v-btn>
      </template>
    </AppPageHeader>

    <v-progress-circular
      v-if="loading"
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

    <v-card v-else-if="loadError">
      <AppEmptyState
        icon="error_outline"
        title="This form could not be opened"
        :description="loadError"
      >
        <template #actions>
          <v-btn
            color="primary"
            variant="flat"
            @click="load"
          >
            Try again
          </v-btn>
        </template>
      </AppEmptyState>
    </v-card>

    <v-row v-else>
      <v-col
        cols="12"
        lg="7"
      >
        <AppServerValidationForm
          v-slot="{submit, loading: saving, getErrors, errorBag}"
          :data="payload"
          :endpoint="endpoint"
          :error-groups="errorGroups"
          :method="isEdit ? 'put' : 'post'"
          :success-message="isEdit ? 'Form saved' : 'Form created'"
          @error="onError"
          @success="onSuccess"
        >
          <v-card class="mb-4">
            <v-card-text class="d-flex flex-column ga-4">
              <AppTextField
                v-model="form.name"
                :error-messages="getErrors('name')"
                label="Form name"
                name="name"
              />
              <AppTextarea
                v-model="form.description"
                auto-grow
                :error-messages="getErrors('description')"
                hint="Shown under the name, above the first field"
                label="Description"
                name="description"
                rows="2"
              />
            </v-card-text>
          </v-card>

          <v-card class="mb-4">
            <v-card-title>
              <h2 class="text-title-large my-0">
                Fields
              </h2>
            </v-card-title>
            <v-card-text>
              <v-alert
                v-if="responses"
                class="mb-4"
                :text="`People have already sent this form ${responses === 1 ? 'once' : `${responses} times`}. Their answers keep the questions as they were asked.`"
                type="info"
                variant="tonal"
              />
              <v-alert
                v-if="getErrors('schema').length"
                class="mb-4"
                :text="getErrors('schema')[0]"
                type="error"
                variant="tonal"
              />

              <div class="d-flex flex-column ga-2">
                <FormFieldEditor
                  v-for="(field, index) in fields"
                  :key="field.uid"
                  v-model="fields[index]"
                  :count="fields.length"
                  :errors="fieldErrors(errorBag, index)"
                  :has-responses="responses > 0"
                  :index="index"
                  :open="open.includes(field.uid)"
                  @move="moveField(index, $event)"
                  @remove="removeField(index)"
                  @update:open="setOpen(field, $event)"
                />
              </div>

              <v-btn
                class="mt-4"
                color="primary"
                prepend-icon="add"
                variant="tonal"
                @click="addField"
              >
                Add field
              </v-btn>
              <div
                aria-live="polite"
                class="d-sr-only"
              >
                {{ announcement }}
              </div>
            </v-card-text>
          </v-card>

          <v-card>
            <v-card-title>
              <h2 class="text-title-large my-0">
                Publishing
              </h2>
            </v-card-title>
            <v-card-text class="d-flex flex-column ga-4">
              <div class="d-flex flex-column ga-2 form-switches">
                <v-switch
                  v-model="form.is_published"
                  color="primary"
                  density="compact"
                  :error-messages="getErrors('is_published')"
                  hide-details="auto"
                  label="Published"
                  :messages="form.is_published ? 'People can open and send it.' : 'A draft. Nobody can open it yet.'"
                />
                <v-switch
                  v-model="form.is_public"
                  color="primary"
                  density="compact"
                  :error-messages="getErrors('is_public')"
                  hide-details="auto"
                  label="Open to anyone with the link"
                  :messages="form.is_public ? 'No account needed.' : 'Only people who are signed in can open it.'"
                />
              </div>
              <div
                v-if="link"
                class="form-link"
              >
                <div class="text-body-small text-medium-emphasis">
                  Link to this form
                </div>
                <AppCopyableField
                  aria-label="Copy the link to this form"
                  :value="link"
                />
              </div>
              <AppDateInput
                v-model="form.closes_on"
                clearable
                :error-messages="getErrors('closes_at')"
                hide-details="auto"
                hint="Stays open through the end of this day. Leave empty to keep it open."
                label="Closing date"
                name="closes_at"
                persistent-hint
              />
              <AppTextarea
                v-model="form.success_message"
                auto-grow
                :error-messages="getErrors('success_message')"
                hint="Shown after someone sends the form. Leave empty for a standard thank-you."
                label="Success message"
                name="success_message"
                persistent-hint
                rows="2"
              />
            </v-card-text>
            <v-card-actions>
              <v-spacer />
              <v-btn
                :disabled="saving"
                @click="goBack"
              >
                Cancel
              </v-btn>
              <v-btn
                color="primary"
                :loading="saving"
                variant="flat"
                @click="submit"
              >
                {{ isEdit ? 'Save' : 'Create' }}
              </v-btn>
            </v-card-actions>
          </v-card>
        </AppServerValidationForm>
      </v-col>

      <!-- Outside the form above: the preview's inputs are not part of what is
           being saved, and a rule failing in one would have stopped Save. -->
      <v-col
        v-if="hasRoomForPreview"
        cols="12"
        lg="5"
      >
        <v-card class="form-preview">
          <v-card-title class="text-title-large">
            Preview
          </v-card-title>
          <!-- Not v-card-subtitle: its faded gray is 4.3:1 on white, under the
               4.5:1 minimum. -->
          <p class="text-body-medium text-medium-emphasis px-4 mb-4">
            Nothing typed here is saved.
          </p>
          <v-divider />
          <v-card-text>
            <FormPreview
              :description="form.description"
              :fields="fields"
              :name="form.name"
            />
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>

    <AppDialog
      v-if="!hasRoomForPreview"
      v-model="previewing"
      max-width="640"
      scrollable
      title="Preview"
    >
      <template #body>
        <v-card-text>
          <p class="text-body-small text-medium-emphasis mb-4">
            Nothing typed here is saved.
          </p>
          <FormPreview
            :description="form.description"
            :fields="fields"
            :name="form.name"
          />
        </v-card-text>
      </template>
    </AppDialog>
  </v-container>
</template>

<style lang="scss" scoped>
/* Stays beside the field being edited on a long form, and scrolls on its own
   when it is taller than the screen. */
.form-preview {
  position: sticky;
  top: calc(var(--v-layout-top) + 16px);
  max-height: calc(100dvh - var(--v-layout-top) - 32px);
  overflow-y: auto;
}

/* The switch's round end reaches past its track, and past the card's text. Its
   note starts under the label, not under the switch. */
.form-switches {
  padding-inline-start: 8px;

  :deep(.v-input__details) {
    padding-inline-start: 38px;
  }
}

/* An address has no spaces to break at. */
.form-link {
  overflow-wrap: anywhere;
}
</style>
