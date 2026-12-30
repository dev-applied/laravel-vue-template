<script lang="ts" setup>
import {computed, ref} from "vue"
import AppFormBody from "@modules/FormBuilder/resources/ts/components/AppFormBody.vue"
import {blankAnswer, type FormAnswer} from "@modules/FormBuilder/resources/ts/composables/useForm"
import {previewSchema, type EditorField} from "@modules/FormBuilder/resources/ts/utils/formSchema"

/** The form being edited, as people will see it. Its inputs work, and nothing typed in them goes anywhere. */
const props = defineProps<{
  name:        string
  description: string
  fields:      EditorField[]
}>()

const schema = computed(() => previewSchema(props.fields))

// Kept with the type it was typed under: after a field turns from text into a
// dropdown, the old text is not an answer to it.
const typed = ref<Record<string, {type: string, value: FormAnswer}>>({})

const answers = computed(() => Object.fromEntries(schema.value.map((field) => {
  const answer = typed.value[field.key]

  return [field.key, answer?.type === field.type ? answer.value : blankAnswer(field)]
})))

function setAnswer(key: string, value: FormAnswer) {
  const type = schema.value.find((field) => field.key === key)?.type
  if (type) typed.value[key] = {type, value}
}
</script>

<template>
  <AppFormBody
    :answers="answers"
    :description="description.trim()"
    :fields="schema"
    :name="name.trim() || 'Untitled form'"
    preview
    title-tag="h2"
    @answer="setAnswer"
  />
</template>
