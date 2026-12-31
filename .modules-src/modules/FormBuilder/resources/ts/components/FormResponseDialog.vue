<script lang="ts" setup>
import {computed, ref} from "vue"
import AppDialog from "@/components/AppDialog.vue"
import FormAnswerText from "@modules/FormBuilder/resources/ts/components/FormAnswerText.vue"
import type {FormField} from "@modules/FormBuilder/resources/ts/composables/useForm"
import {splitAnswers, submittedAt, type FormResponse} from "@modules/FormBuilder/resources/ts/utils/formResponses"

/**
 * One response in full, with each question as it was asked. The table cuts long
 * answers short, has room for the first few questions, and has no column at all
 * for a question since taken off the form.
 */
const props = defineProps<{
  response:    FormResponse | null
  /** The form's questions today. */
  fields:      FormField[]
  /** Open at the answers to removed fields. */
  showRemoved: boolean
}>()

const open = defineModel<boolean>({required: true})

const removedHeading = ref<HTMLElement[]>()

const sections = computed(() => {
  if (!props.response) return []
  const {current, removed} = splitAnswers(props.response, props.fields)

  return [
    {heading: null, answers: current},
    {heading: "Fields since removed from the form", answers: removed},
  ].filter(({answers}) => answers.length)
})

function onOpened() {
  if (props.showRemoved) removedHeading.value?.[0]?.scrollIntoView({block: "start"})
}
</script>

<template>
  <AppDialog
    v-model="open"
    max-width="640"
    scrollable
    title="Response"
    @after-enter="onOpened"
  >
    <template #body>
      <v-card-text v-if="response">
        <p class="text-body-medium text-medium-emphasis mb-4">
          Sent {{ submittedAt(response) }} by
          <FormAnswerText :text="response.user?.email ?? 'someone who was not signed in'" />
        </p>
        <template
          v-for="section in sections"
          :key="section.heading ?? 'current'"
        >
          <h3
            v-if="section.heading"
            ref="removedHeading"
            class="text-title-medium mb-3"
          >
            {{ section.heading }}
          </h3>
          <dl>
            <template
              v-for="answer in section.answers"
              :key="answer.key"
            >
              <dt class="text-body-small text-medium-emphasis response-answer">
                {{ answer.label }}
              </dt>
              <dd
                class="text-body-large response-answer ms-0 mb-4"
                :class="{'text-medium-emphasis': answer.display === null}"
              >
                <FormAnswerText :text="answer.display ?? 'No answer'" />
              </dd>
            </template>
          </dl>
        </template>
      </v-card-text>
    </template>
  </AppDialog>
</template>

<style lang="scss" scoped>
.response-answer {
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
