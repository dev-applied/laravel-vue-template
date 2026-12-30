<script lang="ts">
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import AppPageHeader from "@/components/AppPageHeader.vue"
import AppPaginationTable from "@/components/AppPaginationTable.vue"
import FormResponseDialog from "@modules/FormBuilder/resources/ts/components/FormResponseDialog.vue"
import type {FormField} from "@modules/FormBuilder/resources/ts/composables/useForm"
import {
  answerTo, askedAs, removedAnswers, submittedAt, type FormResponse,
} from "@modules/FormBuilder/resources/ts/utils/formResponses"

/** What people sent, one row per response, newest first. */
export default defineComponent({
  name: "FormResponsesPage",
  components: {AppEmptyState, AppPageHeader, AppPaginationTable, FormResponseDialog},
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
    }
  },
  computed: {
    headers(): Record<string, unknown>[] {
      // When it was sent and the button that opens it stay put while the
      // answers between them scroll. On a phone the row stacks and none do.
      const pin = (side: "start" | "end") => this.$vuetify.display.xs ? {} : {fixed: side}

      return [
        {title: "Sent", key: "createdAt", sortable: false, nowrap: true, ...pin("start")},
        // Prefixed: a field's own key could be "actions".
        ...(this.form?.schema ?? []).map((field) => ({
          title: field.label, key: `answer-${field.key}`, sortable: false, minWidth: 140,
        })),
        {title: "", key: "actions", sortable: false, align: "end" as const, width: 64, ...pin("end")},
      ]
    },
  },
  async created() {
    await this.load()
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
      const count = removedAnswers(response, this.form?.schema ?? []).length
      if (!count) return null

      return `+ ${count} ${count === 1 ? "answer" : "answers"} to removed fields`
    },
    read(response: FormResponse) {
      this.reading = response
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

    <v-progress-circular
      v-if="loading"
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

    <!-- mobile-breakpoint: under 600px each row stacks its columns. A form can
         have many, and as a table most sat off the edge of a phone. -->
    <AppPaginationTable
      v-else-if="form"
      :endpoint="`forms/${id}/submissions`"
      :headers="headers"
      :items-per-page="25"
      mobile-breakpoint="sm"
      @click:row="onRowClick"
    >
      <template #[`item.createdAt`]="{item}">
        <div class="py-2">
          {{ submittedAt(item) }}
          <div
            v-if="item.user"
            class="text-body-small text-medium-emphasis"
          >
            by {{ item.user.email }}
          </div>
          <div
            v-if="removedNote(item)"
            class="text-body-small text-medium-emphasis"
          >
            {{ removedNote(item) }}
          </div>
        </div>
      </template>

      <template
        v-for="field in form.schema"
        :key="field.key"
        #[`item.answer-${field.key}`]="{item}"
      >
        <div class="response-cell py-2">
          <div
            v-if="answerTo(item, field)?.display"
            class="response-cell__answer"
          >
            {{ answerTo(item, field)?.display }}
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
      :response="reading"
    />
  </v-container>
</template>

<style lang="scss" scoped>
/* `break-word`, not `anywhere`: that let the column shrink to a few letters and
   split every email address in two. The width stops one long unbroken answer
   from taking the whole table. */
.response-cell {
  max-width: 20rem;
  overflow-wrap: break-word;

  /* Stacked on a phone there is no column to shrink, and one long unbroken
     answer pushed every value on the page past the right edge. */
  .v-data-table__tr--mobile & {
    overflow-wrap: anywhere;
  }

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
</style>
