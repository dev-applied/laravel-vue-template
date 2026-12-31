<script lang="ts">
import {defineComponent, markRaw} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import AppPaginationTable from "@/components/AppPaginationTable.vue"
import FormAnswerText from "@modules/FormBuilder/resources/ts/components/FormAnswerText.vue"
import FormResponseDialog from "@modules/FormBuilder/resources/ts/components/FormResponseDialog.vue"
import type {FormField} from "@modules/FormBuilder/resources/ts/composables/useForm"
import {
  ACTION, answerTo, askedAs, questionsThatFit, questionWidth, removedAnswers, SENT, submittedAt, type FormResponse,
} from "@modules/FormBuilder/resources/ts/utils/formResponses"

/** What people sent, one row per response, newest first. */
export default defineComponent({
  name: "FormResponsesPage",
  components: {AppEmptyState, AppPageHeader, AppPaginationTable, FormAnswerText, FormResponseDialog},
  props: {
    id: {type: [Number, String], required: true},
  },
  data() {
    return {
      form:      null as {name: string, schema: FormField[]} | null,
      loading:   true,
      forbidden: false,
      loadError: null as string | null,
      reading:   null as FormResponse | null,
      dialog:    false,
      // Opened from the "removed field" button, so the dialog starts there.
      showRemoved: false,
      width:       0,
      observer:    null as ResizeObserver | null,
    }
  },
  computed: {
    questions(): FormField[] {
      return this.form?.schema ?? []
    },
    // On a phone a row stacks its answers, so all of them fit.
    columns(): FormField[] {
      return this.$vuetify.display.xs
        ? this.questions
        : this.questions.slice(0, questionsThatFit(this.width, this.questions))
    },
    headers(): Record<string, unknown>[] {
      return [
        {title: "Sent", key: "createdAt", sortable: false, minWidth: SENT},
        // Prefixed: a field's own key could be "actions".
        ...this.columns.map((field) => ({
          title: field.label, key: `answer-${field.key}`, sortable: false, minWidth: questionWidth(field),
        })),
        {title: "", key: "actions", sortable: false, align: "end" as const, width: ACTION},
      ]
    },
  },
  async created() {
    await this.load()
  },
  mounted() {
    // The side menu opens and closes without the window changing size, so this
    // follows the room the table has.
    const area = this.$refs.area as HTMLElement
    this.width = area.offsetWidth
    if (typeof ResizeObserver === "undefined") return

    this.observer = markRaw(new ResizeObserver(() => {
      this.width = area.offsetWidth
    }))
    this.observer.observe(area)
  },
  beforeUnmount() {
    this.observer?.disconnect()
  },
  methods: {
    answerTo, askedAs, submittedAt,
    // The form first: it names the columns, and it is where a refusal shows.
    // The table shows a refusal as raw server text.
    async load() {
      this.loading = true
      this.loadError = null
      const response = await this.$http.get(`/forms/${this.id}`).catch(e => e)
      this.loading = false
      this.forbidden = response.status === 403
      if (this.forbidden) return
      if (this.$error(response.status, response.data?.message, false, false)) {
        this.loadError = response.data?.message ?? "Something went wrong."
        return
      }

      this.form = response.data
    },
    removedNote(response: FormResponse): string | null {
      const count = removedAnswers(response, this.questions).length
      if (!count) return null

      return count === 1 ? "See 1 answer to a removed field" : `See ${count} answers to removed fields`
    },
    read(response: FormResponse, showRemoved = false) {
      this.reading = response
      this.showRemoved = showRemoved
      this.dialog = true
    },
    onRowClick(_event: PointerEvent, {item}: {item: FormResponse}) {
      this.read(item)
    },
  },
})
</script>

<template>
  <v-container fluid>
    <AppPageHeader
      :back-to="$routeTo(ROUTES.FORMS)"
      :subtitle="form?.name"
      title="Responses"
    >
      <template
        v-if="form"
        #actions
      >
        <v-btn
          prepend-icon="edit"
          :to="$routeTo(ROUTES.FORM_EDIT, {id: String(id)})"
          variant="text"
        >
          Edit form
        </v-btn>
      </template>
    </AppPageHeader>

    <!-- Always here, so its width is known before the table is drawn. -->
    <div ref="area" />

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

    <p
      v-else-if="columns.length < questions.length"
      class="text-body-medium text-medium-emphasis mb-2"
    >
      Showing the first {{ columns.length }} of {{ questions.length }} questions. Open a response to read every answer.
    </p>

    <!-- mobile-breakpoint: under 600px each row stacks its columns. A form can
         have many, and as a table most sat off the edge of a phone. -->
    <AppPaginationTable
      v-if="form"
      :endpoint="`forms/${id}/submissions`"
      :headers="headers"
      :items-per-page="25"
      mobile-breakpoint="sm"
      @click:row="onRowClick"
    >
      <template #[`item.createdAt`]="{item}">
        <div class="py-2">
          <span class="text-no-wrap">{{ submittedAt(item) }}</span>
          <div
            v-if="item.user"
            class="text-body-small text-medium-emphasis response-cell"
          >
            by <FormAnswerText :text="item.user.email" />
          </div>
          <button
            v-if="removedNote(item)"
            class="removed-note text-body-small text-primary"
            type="button"
            @click.stop="read(item, true)"
          >
            {{ removedNote(item) }}
          </button>
        </div>
      </template>

      <template
        v-for="field in columns"
        :key="field.key"
        #[`item.answer-${field.key}`]="{item}"
      >
        <div class="response-cell py-2">
          <div
            v-if="answerTo(item, field)?.display"
            class="response-cell__answer"
          >
            <FormAnswerText :text="answerTo(item, field)?.display ?? ''" />
          </div>
          <span
            v-else
            class="text-medium-emphasis"
          >{{ answerTo(item, field) ? 'No answer' : 'Not asked' }}</span>
          <div
            v-if="askedAs(item, field)"
            class="text-body-small text-medium-emphasis"
          >
            Asked as “{{ askedAs(item, field) }}”
          </div>
        </div>
      </template>

      <template #[`item.actions`]="{item}">
        <v-btn
          :aria-label="`Read the response sent ${submittedAt(item)}`"
          icon="visibility"
          size="small"
          title="Read"
          variant="text"
          @click.stop="read(item)"
        />
      </template>

      <template #no-data>
        <AppEmptyState
          description="What people send will be listed here, newest first."
          icon="inbox"
          title="No responses yet"
        />
      </template>
    </AppPaginationTable>

    <FormResponseDialog
      v-model="dialog"
      :fields="questions"
      :response="reading"
      :show-removed="showRemoved"
    />
  </v-container>
</template>

<style lang="scss" scoped>
/* A long unbroken answer breaks instead of widening its column, so the table
   always fits. The columns' own minimum width keeps ordinary words and email
   addresses whole. */
.response-cell {
  max-width: 20rem;
  overflow-wrap: anywhere;

  /* Three lines, so one long answer does not push the rest of the list off the
     screen. The whole of it is one click away. */
  &__answer {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
}

/* On a phone the question and its answer share the row half and half. A short
   question gives the answer what it does not use. */
:deep(.v-data-table__tr--mobile > td) {
  grid-template-columns: fit-content(50%) 1fr;
}

.removed-note {
  padding: 4px 0;
  border: 0;
  background: transparent;
  font-family: inherit;
  text-align: inherit;
  text-decoration: underline;

  &:focus-visible {
    outline: 2px solid rgb(var(--v-theme-primary));
    outline-offset: 2px;
  }
}
</style>
