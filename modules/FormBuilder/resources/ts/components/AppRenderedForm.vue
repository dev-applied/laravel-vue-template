<script lang="ts">
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import dayjs from "@/utils/dayjs"
import AppFormBody from "@modules/FormBuilder/resources/ts/components/AppFormBody.vue"
import useForm from "@modules/FormBuilder/resources/ts/composables/useForm"

/**
 * A whole builder-defined form. Drop it anywhere:
 *
 *   <AppRenderedForm slug="volunteer-intake" />
 */
export default defineComponent({
  name: "AppRenderedForm",
  components: {AppEmptyState, AppFormBody},
  props: {
    slug:      {type: String, required: true},
    showTitle: {type: Boolean, default: true},
  },
  // `loaded` carries the form, for a page that wants its name.
  emits: ['loaded', 'submitted'],
  setup(props) {
    return useForm(props.slug)
  },
  computed: {
    /** Why there is no form to show, in the visitor's own time zone. */
    reason(): string {
      switch (this.failure?.reason) {
        case "missing": return "There is no form at this address."
        case "sign_in": return "Sign in to open this form."
        case "closed":  return `This form closed on ${dayjs(this.failure.closedAt).format("MMMM D, YYYY")}.`
        default:        return this.failure?.message ?? ""
      }
    },
  },
  mounted() {
    this.open()
  },
  methods: {
    async open() {
      await this.load()
      if (this.form) this.$emit('loaded', this.form)
    },
    async send() {
      // The date input checks its date when it is left, and Enter sends without
      // leaving. A date that does not exist stays on screen beside an error,
      // but its answer is emptied, and sending that recorded no answer.
      const from = document.activeElement as HTMLElement | null
      from?.blur()
      // Clears what the server said last time, so what is still red after this
      // is a field's own doing. Two ticks: one for the date input to decide,
      // one for the page to show it.
      this.errors = {}
      await this.$nextTick()
      await this.$nextTick()

      if (!this.focusFirstError() && await this.submit()) {
        this.$emit('submitted')
        return
      }

      await this.$nextTick()
      if (!this.focusFirstError()) from?.focus()
    },
    // It may be above the screen, where turning red shows nobody anything.
    // Focus also has a screen reader read it out.
    focusFirstError(): boolean {
      const field = (this.$el as HTMLElement).querySelector('.v-input--error')
      field?.querySelector<HTMLElement>('input:not([type="hidden"]), textarea')?.focus()

      return field !== null
    },
  },
})
</script>

<template>
  <div class="app-rendered-form">
    <v-skeleton-loader
      v-if="loading"
      type="article, actions"
    />

    <AppEmptyState
      v-else-if="failure?.reason === 'error'"
      icon="error_outline"
      title="This form could not be loaded"
      :description="reason"
    >
      <template #actions>
        <v-btn
          color="primary"
          variant="flat"
          @click="open"
        >
          Try again
        </v-btn>
      </template>
    </AppEmptyState>

    <AppEmptyState
      v-else-if="failure"
      :icon="{missing: 'search_off', closed: 'event_busy', sign_in: 'lock'}[failure.reason]"
      title="This form is not available"
      :description="reason"
    >
      <!-- The sign-in page reads `to` and comes back here. -->
      <template
        v-if="failure.reason === 'sign_in'"
        #actions
      >
        <v-btn
          color="primary"
          :to="$routeTo(ROUTES.LOGIN, {}, {to: $route.fullPath})"
          variant="flat"
        >
          Sign in
        </v-btn>
      </template>
    </AppEmptyState>

    <v-alert
      v-else-if="submitted"
      type="success"
      variant="tonal"
    >
      {{ message }}
    </v-alert>

    <AppFormBody
      v-else-if="form"
      :answers="answers"
      :description="form.description"
      :errors="errors"
      :fields="fields"
      :name="form.name"
      :show-title="showTitle"
      :submitting="submitting"
      @answer="setAnswer"
      @submit="send"
    />
  </div>
</template>
