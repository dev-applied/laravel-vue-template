<script lang="ts" setup>
import {ref} from "vue"
import AppNumberInput from "@/components/fields/AppNumberInput.vue"

/**
 * The kernel's number input, with two things changed.
 *
 * It passes on numbers only. For every key the kernel's input emits what is in
 * the box ("1.") and then the number that makes (1). Bound to both, the box was
 * redrawn with the number and lost its decimal point, so typing 1.25 made 125.
 * The number alone is enough: "1." is still 1, nothing is redrawn, and the
 * point stays.
 *
 * And it says so when a whole-number field leaves a decimal point out. 1.5
 * became 15 there without a word.
 */
const props = defineProps<{
  modelValue: number | null
  decimals:   number
}>()

const emit = defineEmits<{"update:modelValue": [value: number | null]}>()

const pointLeftOut = ref(false)

function onUpdate(value: string | number | null) {
  if (typeof value !== "string") emit("update:modelValue", value)
}

function onBeforeInput(event: Event) {
  if (props.decimals === 0 && /^[.,]$/.test((event as InputEvent).data ?? "")) pointLeftOut.value = true
}
</script>

<template>
  <!-- `numeric` gives a phone's keypad no decimal point to press. -->
  <AppNumberInput
    :decimals="decimals"
    :inputmode="decimals === 0 ? 'numeric' : 'decimal'"
    :messages="pointLeftOut ? 'Whole numbers only. The decimal point was left out.' : undefined"
    :model-value="modelValue"
    @beforeinput="onBeforeInput"
    @focus="pointLeftOut = false"
    @update:model-value="onUpdate"
  />
</template>
