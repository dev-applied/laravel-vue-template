<script lang="ts">
import {defineComponent} from "vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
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
  emits: ['submitted'],
  setup(props) {
    return useForm(props.slug)
  },
  mounted() {
    this.load()
  },
  methods: {
    async send() {
      if (await this.submit()) {
        this.$emit('submitted')
        return
      }

      // The first field with a problem may be above the screen, where turning
      // red shows nobody anything. Focus also has a screen reader read it out.
      await this.$nextTick()
      ;(this.$el as HTMLElement).querySelector<HTMLElement>(
        '.v-input--error input:not([type="hidden"]), .v-input--error textarea',
      )?.focus()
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

    <!-- One answer for a draft, a closed form, a wrong address and a form that
         needs a sign-in. The server will not say which, so that nobody can
         find out what forms exist by trying addresses. -->
    <AppEmptyState
      v-else-if="failure?.gone"
      icon="search_off"
      title="This form is not available"
      description="It may have closed, or only people who are signed in can open it. If you were sent a link to it, sign in and try again."
    />

    <AppEmptyState
      v-else-if="failure"
      icon="error_outline"
      title="This form could not be loaded"
      :description="failure.message"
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
