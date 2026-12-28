<template>
  <!-- No validate-on here: the field follows its form (invalid-input in
       AppServerValidationForm), so a corrected number clears while the user
       types. A hardcoded blur kept it red until the field lost focus, and sat
       after v-bind so no caller could override it. -->
  <v-text-field
    ref="inputRef"
    v-model="model"
    :class="$attrs.class"
    :maxlength="$attrs.maxlength || 16"
    v-bind="attrs"
    @click:clear="clear"
  >
    <template #message="message">
      <span v-html="message.message" />
    </template>
  </v-text-field>
</template>


<script lang="ts" setup>
import {CurrencyDisplay, useCurrencyInput} from 'vue-currency-input'
import {type PropType, useAttrs, watch} from 'vue'
import {VTextField} from "vuetify/components"

const model = defineModel({
  default: null,
  type: [Number, String] as PropType<string | number | null>,
})

defineOptions({inheritAttrs: false})
const props = defineProps({
  decimals: {
    type: [Number, String],
    default: 2
  },
  displayCurrencySymbol: {
    type: Boolean,
    default: false
  }
})

const attrs = useAttrs()

const {inputRef, setOptions} = useCurrencyInput({
  currency: 'USD',
  currencyDisplay: props.displayCurrencySymbol ? CurrencyDisplay.narrowSymbol : CurrencyDisplay.hidden,
  precision: Number(props.decimals),
})

const clear = () => {
  model.value = null
}

watch(() => props.decimals, (newDecimals) => {
  setOptions({
    precision: Number(newDecimals),
    currency: 'USD'
  })
})
</script>
