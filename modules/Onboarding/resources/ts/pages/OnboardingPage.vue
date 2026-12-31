<script lang="ts">
import AppPageHeader from "@/components/AppPageHeader.vue"
import {defineComponent} from "vue"
import {useOnboarding, type OnboardingStep} from "@modules/Onboarding/resources/ts/composables/useOnboarding"
import AppEmptyState from "@/components/AppEmptyState.vue"

export default defineComponent({
  name: "OnboardingPage",
  components: {AppPageHeader, AppEmptyState},
  setup() {
    return useOnboarding()
  },
  data() {
    return {busy: null as string | null}
  },
  computed: {
    percent(): number {
      return this.state.total === 0 ? 100 : Math.round((this.state.completedCount / this.state.total) * 100)
    },
    hasSkippable(): boolean {
      return this.state.steps.some((step: OnboardingStep) => !step.required && !step.completed && !step.skipped)
    },
  },
  async created() {
    await this.load(true)
  },
  methods: {
    async doComplete(step: OnboardingStep) {
      this.busy = step.key
      await this.complete(step.key)
      this.busy = null
    },
    async doSkip(step: OnboardingStep) {
      this.busy = step.key
      await this.skip(step.key)
      this.busy = null
    },
    go(step: OnboardingStep) {
      if (!step.route?.name) return
      void this.$router.push(this.$routeTo(step.route.name, step.route.params ?? {}))
    },
  },
})
</script>

<template>
  <v-container class="py-8">
    <AppPageHeader title="Set up your account">
      <template #actions>
        <v-btn
          v-if="hasSkippable"
          variant="text"
          @click="skipAll"
        >
          Skip the optional steps
        </v-btn>
      </template>
    </AppPageHeader>

    <p class="text-body-medium text-medium-emphasis">
      {{ state.completedCount }} of {{ state.total }} done.
      <template v-if="state.outstandingRequired > 0">
        {{ state.outstandingRequired }} still required.
      </template>
    </p>

    <v-progress-linear
      :model-value="percent"
      color="primary"
      height="8"
      rounded
      class="mb-6"
      :aria-label="`Setup ${percent}% complete`"
    />

    <!--
      Steps are registry-driven, so an install that has registered none — every
      project on day one — otherwise gets a progress bar reading "0 of 0 done"
      above an empty list. For developers: register steps from a service
      provider with OnboardingRegistry::register(). Users only see that there
      is nothing to set up.
    -->
    <AppEmptyState
      v-if="!state.steps.length"
      icon="checklist"
      title="Nothing to set up"
      description="There are no setup steps for your account."
    />

    <!-- :lines="false" and text-wrap: a step's title and description wrap
         instead of being cut off with an ellipsis on a phone. -->
    <v-list
      v-else
      :lines="false"
    >
      <v-list-item
        v-for="step in state.steps"
        :key="step.key"
        :prepend-icon="step.completed ? 'check_circle' : (step.icon ?? 'radio_button_unchecked')"
        :class="step.completed ? 'text-medium-emphasis' : ''"
      >
        <v-list-item-title
          class="text-wrap"
          :class="step.completed ? 'text-decoration-line-through' : ''"
        >
          {{ step.label }}
          <v-chip
            v-if="!step.required"
            size="x-small"
            label
            class="ms-2"
          >
            Optional
          </v-chip>
          <v-chip
            v-if="step.skipped"
            size="x-small"
            label
            color="warning"
            class="ms-2"
          >
            Skipped
          </v-chip>
        </v-list-item-title>
        <v-list-item-subtitle v-if="step.description">
          {{ step.description }}
        </v-list-item-subtitle>

        <template #append>
          <div class="d-flex align-center ga-2">
            <v-btn
              v-if="!step.completed && step.route"
              color="primary"
              variant="tonal"
              size="small"
              @click="go(step)"
            >
              Go
            </v-btn>
            <v-btn
              v-if="!step.completed && !step.route && !step.autoDetected"
              color="primary"
              variant="tonal"
              size="small"
              :loading="busy === step.key"
              @click="doComplete(step)"
            >
              Mark done
            </v-btn>
            <span
              v-if="!step.completed && !step.route && step.autoDetected"
              class="text-body-small text-medium-emphasis"
            >
              Ticks itself
            </span>
            <v-btn
              v-if="!step.completed && !step.skipped && !step.required"
              variant="text"
              size="small"
              :loading="busy === step.key"
              @click="doSkip(step)"
            >
              Skip
            </v-btn>
          </div>
        </template>
      </v-list-item>
    </v-list>

    <!--
      `state.complete` is true when nothing required is outstanding, which is
      also true when NOTHING IS REGISTERED — so a fresh install showed "No
      onboarding steps registered yet" and "You are all set" one above the
      other, which cannot both be useful.
    -->
    <v-alert
      v-if="state.complete && state.steps.length"
      type="success"
      variant="tonal"
      class="mt-6"
      role="status"
    >
      You are all set — everything required is done.
    </v-alert>
  </v-container>
</template>
