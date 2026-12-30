<script lang="ts" setup>
import AppDialog from "@/components/AppDialog.vue"
import {submittedAt, type FormResponse} from "@modules/FormBuilder/resources/ts/utils/formResponses"

/**
 * One response in full, with each question as it was asked. The table cuts long
 * answers short and only has columns for the questions the form asks today.
 */
defineProps<{response: FormResponse | null}>()

const open = defineModel<boolean>({required: true})
</script>

<template>
  <AppDialog
    v-model="open"
    max-width="640"
    scrollable
    title="Response"
  >
    <template #body>
      <v-card-text v-if="response">
        <p class="text-body-medium text-medium-emphasis mb-4">
          Sent {{ submittedAt(response) }} by {{ response.user?.email ?? 'someone who was not signed in' }}
        </p>
        <dl>
          <template
            v-for="answer in response.answers"
            :key="answer.key"
          >
            <dt class="text-body-small text-medium-emphasis">
              {{ answer.label }}
            </dt>
            <dd
              class="text-body-large response-answer ms-0 mb-4"
              :class="{'text-medium-emphasis': answer.display === null}"
            >
              {{ answer.display ?? 'No answer' }}
            </dd>
          </template>
        </dl>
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
