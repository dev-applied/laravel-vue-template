<script lang="ts" setup>
import {ref, watch} from "vue"
import AppTextField from "@/components/fields/AppTextField.vue"
import {readNumber} from "@modules/FormBuilder/resources/ts/utils/formNumbers"

/**
 * A text box that is read as a number. What is typed stays as it was typed, and
 * text that is not a number is passed on as text, for the form to refuse.
 *
 * Not the kernel's AppNumberInput, which rewrites the box on every key. It
 * leaves out whatever does not fit, so 1.5 became 15 where only whole numbers
 * are taken, 4.25 became 4.2 where one decimal place is, and the wrong number
 * was sent.
 */
const model = defineModel<number | string | null>({required: true})

defineProps<{decimals: number}>()

const text = ref("")

// Only when it changed somewhere else. "1." and "1,000" read as 1 and 1000, and
// must not turn into that while somebody is typing.
watch(model, (value) => {
  if (readNumber(text.value) !== value) text.value = String(value ?? "")
}, {immediate: true})

function onType(typed: string | null | undefined) {
  text.value = typed ?? ""
  model.value = readNumber(text.value)
}
</script>

<template>
  <!-- `numeric` gives a phone's keypad no decimal point to press. -->
  <AppTextField
    :inputmode="decimals === 0 ? 'numeric' : 'decimal'"
    :model-value="text"
    :rules="[]"
    @update:model-value="onType"
  />
</template>
