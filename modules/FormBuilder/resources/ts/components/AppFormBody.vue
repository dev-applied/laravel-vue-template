<script lang="ts" setup>
import AppFormField from "@modules/FormBuilder/resources/ts/components/AppFormField.vue"
import type {FormAnswer, FormField} from "@modules/FormBuilder/resources/ts/composables/useForm"

/**
 * What a form looks like: title, description, fields and Submit. Both the real
 * form and the preview beside the editor are drawn by this, so the preview
 * cannot drift from what people get.
 */
withDefaults(defineProps<{
  name:         string
  description?: string | null
  fields:       FormField[]
  answers:      Record<string, FormAnswer>
  /** Keyed `answers.<key>`, as the server names them. */
  errors?:      Record<string, string[]>
  showTitle?:   boolean
  /** The preview sits on a page that already has an h1. */
  titleTag?:    "h1" | "h2"
  submitting?:  boolean
  /** Shows Submit switched off. */
  preview?:     boolean
}>(), {
  description: null,
  errors:      () => ({}),
  showTitle:   true,
  titleTag:    "h1",
  submitting:  false,
  preview:     false,
})

defineEmits<{
  answer: [key: string, value: FormAnswer]
  submit: []
}>()
</script>

<template>
  <div>
    <div
      v-if="showTitle"
      class="mb-4"
    >
      <component
        :is="titleTag"
        class="text-headline-small mt-0 app-form-body__text"
      >
        {{ name }}
      </component>
      <p
        v-if="description"
        class="text-body-medium text-medium-emphasis mt-1 app-form-body__text"
      >
        {{ description }}
      </p>
    </div>

    <p
      v-if="fields.some((field) => field.required)"
      class="text-body-small text-medium-emphasis mb-4"
    >
      Questions marked <span class="text-error">*</span> are required.
    </p>

    <!--
      A plain v-form. AppServerValidationForm makes the request itself (endpoint,
      method and data are required props), and useForm's submit() already posts
      the answers and hands back the field errors.
    -->
    <v-form @submit.prevent="preview || $emit('submit')">
      <AppFormField
        v-for="field in fields"
        :key="field.key"
        class="mb-5"
        :error-messages="errors[`answers.${field.key}`]"
        :field="field"
        :model-value="answers[field.key]"
        @update:model-value="$emit('answer', field.key, $event)"
      />

      <div class="d-flex justify-end mt-4">
        <v-btn
          color="primary"
          :disabled="preview"
          :loading="submitting"
          type="submit"
          variant="flat"
        >
          Submit
        </v-btn>
      </div>
    </v-form>
  </div>
</template>

<style lang="scss" scoped>
/* An author types these: keep their line breaks, and never let one long word
   push the card wider than the screen. */
.app-form-body__text {
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
