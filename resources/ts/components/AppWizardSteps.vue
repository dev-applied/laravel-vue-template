<template>
  <div class="app-wizard">
    <!-- hide-actions: given items, v-stepper draws its own Previous/Next row,
         which knows nothing about `valid`. That row let a user move past a
         step this component had locked (the import wizard went to Preview
         with no file), and it doubled the buttons below.
         mobile-breakpoint: under 600px the stepper shows numbers only. With
         four titles they ran into each other ("FileMap columns"); the current
         step's title shows above its content instead. -->
    <v-stepper
      v-model="current"
      :items="stepTitles"
      :alt-labels="altLabels"
      flat
      hide-actions
      mobile-breakpoint="sm"
      class="bg-transparent"
    />

    <v-card
      variant="outlined"
      class="mt-4"
    >
      <v-card-text class="pa-4">
        <div class="app-wizard__phone-title d-sm-none text-title-small mb-3">
          {{ steps[current - 1]?.title }}
        </div>
        <slot :name="`step-${current}`" />
      </v-card-text>

      <v-divider />

      <v-card-actions>
        <v-btn
          variant="text"
          :disabled="current === 1"
          @click="previous"
        >
          Previous
        </v-btn>
        <v-spacer />
        <span class="text-body-small text-medium-emphasis me-2">
          Step {{ current }} of {{ steps.length }}
        </span>
        <v-btn
          v-if="!isLast"
          color="primary"
          :disabled="!canAdvance"
          @click="next"
        >
          Next
        </v-btn>
        <v-btn
          v-else
          color="success"
          :disabled="!canFinish"
          :loading="finishing"
          @click="onFinish"
        >
          {{ finishText }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </div>
</template>

<script lang="ts" setup>
import { computed } from "vue"

export interface WizardStep {
  title:  string
  /** Set false to gate "Next" / "Finish" on this step. Undefined = always allowed. */
  valid?: boolean
}

const props = withDefaults(defineProps<{
  steps:        WizardStep[]
  /** 1-based step index. v-model. */
  modelValue?:  number
  finishText?:  string
  finishing?:   boolean
  altLabels?:   boolean
}>(), {
  modelValue: 1,
  finishText: "Finish",
  finishing:  false,
  altLabels:  true,
})

const emit = defineEmits<{
  "update:modelValue": [step: number]
  finish:              []
}>()

const current = computed({
  get: () => props.modelValue,
  set: (v) => emit("update:modelValue", v),
})

// A warning glyph marks an EARLIER step that is no longer valid (the user
// went back and changed it). Steps not reached yet are incomplete, not wrong:
// marking them put a warning on File and Preview before anything was done.
const stepTitles = computed(() =>
  props.steps.map((s, i) => s.valid === false && i + 1 < current.value ? `⚠ ${s.title}` : s.title),
)

const isLast     = computed(() => current.value === props.steps.length)
const canAdvance = computed(() => props.steps[current.value - 1]?.valid !== false)
const canFinish  = computed(() => props.steps.every(s => s.valid !== false))

function previous() { if (current.value > 1) current.value-- }
function next()     { if (current.value < props.steps.length && canAdvance.value) current.value++ }

function onFinish() {
  if (canFinish.value) emit("finish")
}
</script>

<style lang="scss" scoped></style>
