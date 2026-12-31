<script lang="ts" setup>
import {computed, nextTick, ref} from "vue"
import AppTextField from "@/components/fields/AppTextField.vue"
import {
  addChoice, moveItem, optionsFromChoices, removeChoice, type EditorChoice,
} from "@modules/FormBuilder/resources/ts/utils/formSchema"

/** The choices of a dropdown or a set of buttons, in the order people see them. */
const choices = defineModel<EditorChoice[]>({required: true})

const props = defineProps<{
  /** Also edit what each choice stores. */
  showValues: boolean
  /** This field's server errors, keyed `options.<n>.label` or `options.<n>.value`. */
  errors:     Record<string, string[]>
}>()

const root = ref<HTMLElement>()

// What a choice will store if its box is left empty, shown as the placeholder.
const generated = computed(() => optionsFromChoices(choices.value).map((option) => String(option.value)))

const labelErrors = (index: number): string[] => [
  // "Needs at least one choice" has no row of its own. The first one shows it.
  ...(index === 0 ? props.errors.options ?? [] : []),
  ...(props.errors[`options.${index}.label`] ?? []),
]

async function focusRow(index: number, selector = "input") {
  await nextTick()
  root.value?.querySelectorAll(".choice-row")[index]?.querySelector<HTMLElement>(selector)?.focus()
}

function add(after?: number) {
  choices.value = addChoice(choices.value, after)
  focusRow(after === undefined ? choices.value.length - 1 : after + 1)
}

function remove(index: number) {
  choices.value = removeChoice(choices.value, index)
  focusRow(Math.min(index, choices.value.length - 1))
}

function move(from: number, to: number) {
  choices.value = moveItem(choices.value, from, to)
  // At either end the button just pressed is switched off and cannot hold focus.
  const selector = to < from ? "[data-move=up]" : "[data-move=down]"
  const atEnd = to === 0 || to === choices.value.length - 1
  focusRow(to, atEnd ? "button:not([disabled])" : selector)
}
</script>

<template>
  <div
    ref="root"
    role="group"
    aria-label="Choices"
    class="mb-2"
  >
    <div class="text-body-medium font-weight-medium mb-2">
      Choices
    </div>

    <div
      v-for="(choice, index) in choices"
      :key="choice.uid"
      class="choice-row"
    >
      <AppTextField
        v-model="choice.label"
        class="choice-row__label"
        density="compact"
        :error-messages="labelErrors(index)"
        :label="`Choice ${index + 1}`"
        :rules="[]"
        @keydown.enter.prevent="add(index)"
      />
      <AppTextField
        v-if="showValues"
        v-model="choice.value"
        :aria-label="`Stored value of choice ${index + 1}`"
        class="choice-row__value"
        density="compact"
        :error-messages="errors[`options.${index}.value`]"
        label="Stored as"
        persistent-placeholder
        :placeholder="generated[index]"
        :rules="[]"
      />
      <div class="d-flex flex-nowrap ms-auto">
        <v-btn
          :aria-label="`Move choice ${index + 1} up`"
          data-move="up"
          :disabled="index === 0"
          icon="arrow_upward"
          size="small"
          variant="text"
          @click="move(index, index - 1)"
        />
        <v-btn
          :aria-label="`Move choice ${index + 1} down`"
          data-move="down"
          :disabled="index === choices.length - 1"
          icon="arrow_downward"
          size="small"
          variant="text"
          @click="move(index, index + 1)"
        />
        <v-btn
          :aria-label="`Remove choice ${index + 1}`"
          icon="close"
          size="small"
          variant="text"
          @click="remove(index)"
        />
      </div>
    </div>

    <v-btn
      prepend-icon="add"
      size="small"
      variant="text"
      @click="add()"
    >
      Add choice
    </v-btn>
  </div>
</template>

<style lang="scss" scoped>
/* The text gives way to the buttons, never the other way around: on a phone the
   stored value drops to its own line. */
.choice-row {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 8px;

  &__label {
    flex: 1 1 9rem;
  }

  &__value {
    flex: 1 1 8rem;
  }
}
</style>
