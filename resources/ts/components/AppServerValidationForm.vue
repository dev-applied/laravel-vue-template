<script generic="T" lang="ts" setup>
import {type MaybeRef, nextTick, ref, toValue, watch} from "vue"
import useHttp from "@/composables/useHttp"
import get from "lodash.get"
import cloneDeep from "lodash.clonedeep"
import {useMessageStore} from "@/stores/message.ts"
import FormInvalidError from "@/utils/FormInvalidError"

const props = withDefaults(defineProps<{
  endpoint: MaybeRef<string>,
  method?: MaybeRef<string>,
  data: MaybeRef<T>,
  hideSuccess?: boolean,
  hideValidationErrors?: boolean,
  successMessage?: MaybeRef<string>,
  /**
   * Vuetify's validate-on. Defaults to `invalid-input`: a field shows no error
   * until the user leaves it or submits the form. Once a field shows an error,
   * it re-checks on every keystroke, so the error clears as soon as the value
   * is fixed. Rules still run silently on mount, so the form's valid state is
   * known on a prefilled edit form.
   *
   * Avoid `eager`: it paints every required field red before the user has
   * typed anything, and a dialog repaints them on every reopen. Avoid plain
   * `blur`: a corrected field stays red until it loses focus. Shopr fixed a
   * Save button that needed two clicks by moving from `blur` to `invalid-input`.
   */
  validateOn?: MaybeRef<string>,
  /**
   * Fields whose server errors clear together. Laravel puts a cross-field
   * error on one field (`required_with` on the link, `after:starts_at` on the
   * end date), but the user often fixes it by changing the other one. Editing
   * any field in a group clears the server errors of every field in it.
   */
  errorGroups?: string[][],
}>(), {
  method: 'post',
  hideSuccess: false,
  hideValidationErrors: false,
  successMessage: 'Success',
  validateOn: 'invalid-input',
  errorGroups: () => [],
})


const emits = defineEmits(['success', 'error'])
const form = ref()

const errorBag = ref<{ [key: string]: string }>({})
const loading = ref<boolean>(false)
const {$http} = useHttp()
// Snapshot from the start, so the first edit after a 422 is compared with what
// was sent. It used to start empty, so that first edit only took the snapshot
// and the error stayed until a second change.
const previousData = ref<any>(cloneDeep(toValue(props.data)))

const getErrors = (field: string) => {
  return get(errorBag.value, field, [])
}

const clearError = (field: string) => {
  delete errorBag.value[field]
}

// Watch for changes in form data and clear errors for modified fields
watch(() => toValue(props.data), (newData) => {
  if (!previousData.value || Object.keys(errorBag.value).length === 0) {
    previousData.value = cloneDeep(newData)
    return
  }

  const changed = (field: string) => get(newData, field) !== get(previousData.value, field)

  // Clear a field's error when it, or any field grouped with it, has changed.
  Object.keys(errorBag.value).forEach((field) => {
    const group = props.errorGroups.find(g => g.includes(field)) ?? [field]
    if (group.some(changed)) {
      clearError(field)
    }
  })

  // Store a deep copy for next comparison
  previousData.value = cloneDeep(newData)
}, { deep: true })

/**
 * After a failed submit, move focus to the first field in this form that shows
 * an error and scroll it to the middle of the screen. With `invalid-input`,
 * submit is often the first moment a field turns red, so a field off screen
 * would change where nobody can see it and the click would look like it did
 * nothing. Focus also makes a screen reader read the field and its error.
 */
const focusFirstError = async (): Promise<boolean> => {
  await nextTick()
  const root = toValue(form)?.$el as HTMLElement | undefined
  const field = root?.querySelector<HTMLElement>(
    '.v-input--error input:not([type="hidden"]), .v-input--error textarea',
  )
  if (!field) {
    return false
  }
  field.focus({preventScroll: true})
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  field.scrollIntoView({block: 'center', behavior: reduceMotion ? 'auto' : 'smooth'})

  return true
}

const submit: () => Promise<void> = async () => {
  if (!((await toValue(form).validate()).valid)) {
    await focusFirstError()
    // Still a rejection, so a caller awaiting submit() stops here. Its own
    // class lets AppErrorBoundary ignore it when a Save is wired as
    // @click="submit" with nothing catching it.
    throw new FormInvalidError()
  }

  const endpoint = toValue(props.endpoint)
  const method = toValue(props.method) ?? 'post'
  let config: any = toValue(props.data)

  if (method === "GET") {
    config = {
      params: config
    }
  }

  loading.value = true
  const {status, data} = await $http[method.toLowerCase()](toValue(endpoint), config).catch((e: any) => e)
  loading.value = false

  if (status === 422 && props.hideValidationErrors) {
    errorBag.value = data?.errors ?? {}
    emits('error', errorBag.value)

    return
  }

  if (status > 204) {
    errorBag.value = data?.errors ?? {}
    emits('error', errorBag.value)
    // A 422 whose errors show under fields on this form needs no toast: the
    // field says it and gets focus. The toast repeated it and covered the
    // dialog's title and close button. Any other failure, or errors for
    // fields this form does not show, still raises one.
    const shownOnField = Object.keys(errorBag.value).length !== 0 && await focusFirstError()
    if (!shownOnField) {
      useMessageStore().addError(data?.message ?? 'Unknown Error')
    }

    return
  }

  if (!props.hideSuccess) {
    useMessageStore().addSuccess(toValue(props.successMessage))
  }
  emits('success', data)
}

defineExpose({
  submit,
})


</script>

<template>
  <v-form
    ref="form"
    :readonly="loading"
    v-bind="$attrs"
    :validate-on="toValue(validateOn) as any"
    @submit.prevent
  >
    <slot v-bind="{ submit, loading, getErrors, errorBag }" />
  </v-form>
</template>
