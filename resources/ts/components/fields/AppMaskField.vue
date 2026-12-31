<template>
  <v-mask-input
    ref="input"
    v-model="internalValue"
    class="field"
    v-bind="maskFieldProps"
  >
    <template
      v-for="(_, name) in $slots"
      #[name]="slotData"
    >
      <!-- `slotData || {}` rather than `slotData`: a zero-argument slot
           (Vuetify's no-data, loading, top, bottom, ...) forwards `undefined`,
           and Vue's guardReactiveProps turns that into null. renderSlot only
           defaults props for `undefined`, so null reaches `props.key` and
           throws — blanking the entire page, not just the slot. -->
      <slot
        :name="name"
        v-bind="slotData || {}"
      />
    </template>
    <template #message="message">
      <span v-html="message.message" />
    </template>
  </v-mask-input>
</template>

<script lang="ts" setup>
import {computed, useAttrs} from "vue"
import type {ComponentSlots} from 'vue-component-type-helpers'
import {useMask} from "vuetify"
import {VMaskInput} from "vuetify/components/VMaskInput"


defineSlots<ComponentSlots<typeof VMaskInput>>()

type Props = /* @vue-ignore */InstanceType<typeof VMaskInput>["$props"]

defineProps<Props>()

const attrs = useAttrs()
const {isComplete, mask: format} = useMask(attrs as unknown as Parameters<typeof useMask>[0])

// Vuetify 4.4 marks a half-typed value invalid but gives no message, so the
// field turned red and blocked Save without saying why.
const completeRule = (value: unknown) => !attrs.mask || !value || isComplete(format(String(value))) || "Finish filling in this field"

const maskFieldProps = computed(() => ({
  ...attrs,
  rules: [...(attrs.rules as any[] | undefined ?? []), completeRule],
}))

const internalValue = defineModel<any>()
</script>

<style lang="scss" scoped>
:deep() {
  .v-mask-input {
    .v-field__outline {
      &::after {
        display: none;
      }

      &::before {
        border-radius: 4px;
        border-width: 1px;
      }
    }

    &:not(.v-input--error) {
      .v-field__outline {
        &::before {
          border-width: 0;
        }
      }
    }
  }
}
</style>
