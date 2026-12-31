<script lang="ts">
import {defineComponent, type PropType} from "vue"
import AppSelect from "@/components/fields/AppSelect.vue"
import AppTextField from "@/components/fields/AppTextField.vue"
import AppTextarea from "@/components/fields/AppTextarea.vue"
import AppDateInput from "@/components/fields/AppDateInput.vue"
import FormNumberInput from "@modules/FormBuilder/resources/ts/components/FormNumberInput.vue"
import type {ChoiceValue, FormAnswer, FormField} from "@modules/FormBuilder/resources/ts/composables/useForm"
import {
  decimalPlaces, decimalsProblem, numberProblem, rangeNote,
} from "@modules/FormBuilder/resources/ts/utils/formNumbers"

const HTML_ENTITIES: Record<string, string> = {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}
// String(): a seeded form can hold a number where text belongs.
const escapeHtml = (text: unknown): string => String(text).replace(/[&<>"']/g, (c) => HTML_ENTITIES[c])

// One page can draw a form more than once, and the same key is in many forms,
// so neither makes an id that is safe to point a label at.
let lastId = 0

/**
 * One declared field, rendered with the kernel's own field components.
 *
 * That is the point of the module: a builder-made form behaves like every
 * hand-built form in the app, including validation display, rather than being
 * a second, worse set of inputs.
 *
 * One difference, on purpose: the question sits above its input. Vuetify's own
 * label is a single line inside the field, and people write questions here
 * ("Anything we should know before your first volunteer day?") that a phone cut
 * off with no way to read the rest.
 */
export default defineComponent({
  name: "AppFormField",
  components: {AppSelect, AppTextField, AppTextarea, AppDateInput, FormNumberInput},
  props: {
    field:      {type: Object as PropType<FormField>, required: true},
    modelValue: {
      // FormAnswer, not `unknown`. `unknown` reads as "anything" but is
      // assignable to nothing, so binding a real answer into this field was an
      // error at every call site.
      type: [String, Number, Boolean, Array] as PropType<FormAnswer>,
      default: null,
    },
    errorMessages: {type: Array as PropType<string[]>, default: () => []},
  },
  emits: ['update:modelValue'],
  data() {
    return {
      inputId: `form-question-${++lastId}`,
      // Somebody has been in this field and gone on to something else.
      left:    false,
    }
  },
  computed: {
    items(): {title: string, value: ChoiceValue}[] {
      return (this.field.options ?? []).map((o) => ({title: o.label, value: o.value}))
    },
    labelId(): string {
      return `${this.inputId}-label`
    },
    // `aria-required`, not `required`, on all of them: a group of radio buttons
    // has no `required`, and Vuetify's select drops it.
    ariaRequired(): "true" | undefined {
      return this.field.required ? "true" : undefined
    },
    // What every input with a question above it takes. Vuetify still gets the
    // label, which names the calendar button of a date field. `single-line`
    // with `persistent-placeholder` keeps it from being drawn inside the field.
    input() {
      return {
        "id":                    this.inputId,
        "label":                 this.field.label,
        "name":                  this.fieldName,
        "aria-labelledby":       this.labelId,
        "aria-required":         this.ariaRequired,
        "hide-details":          "auto" as const,
        "persistent-hint":       true,
        "persistent-placeholder": true,
        // Not the app's 255-character rule: the server sets each type's limit.
        "rules":                 [],
        "single-line":           true,
      }
    },
    // AppTextField and AppNumberInput draw their messages with v-html. Help text
    // and labels are written by whoever builds the form and read by the public,
    // so markup in them has to arrive as text.
    htmlSafeHelp(): string | undefined {
      return this.field.help ? escapeHtml(this.field.help) : undefined
    },
    htmlSafeErrors(): string[] {
      return this.errorMessages.map(escapeHtml)
    },
    // Too many decimal places is wrong as soon as it is typed. The rest may be
    // half an answer ("-", or the 1 of 15), so it waits until the box is left.
    numberErrors(): string[] {
      if (this.errorMessages.length) return this.htmlSafeErrors
      const problem = (this.left ? numberProblem : decimalsProblem)(this.field, this.modelValue)

      return problem ? [problem] : []
    },
    numberNotes(): string[] {
      return [this.htmlSafeHelp, rangeNote(this.field)].filter((note) => !!note) as string[]
    },
    // The server names errors `answers.<key>`, which is what
    // AppServerValidationForm matches on.
    fieldName(): string {
      return `answers.${this.field.key}`
    },
  },
  methods: {
    decimalPlaces,
  },
})
</script>

<template>
  <div
    class="app-form-field"
    @focusout="left = true"
  >
    <!-- A radio group is named by this, but there is no one input to point a
         `for` at. A checkbox has its question beside the box. -->
    <component
      :is="field.type === 'radio' ? 'div' : 'label'"
      v-if="field.type !== 'checkbox'"
      :id="labelId"
      class="app-form-field__question text-body-medium font-weight-medium mb-1"
      :for="field.type === 'radio' ? undefined : inputId"
    >
      {{ field.label }}<span
        v-if="field.required"
        aria-hidden="true"
        class="text-error"
      >&nbsp;*</span>
    </component>

    <AppTextarea
      v-if="field.type === 'textarea'"
      v-bind="input"
      :error-messages="errorMessages"
      :hint="field.help || undefined"
      :model-value="modelValue"
      :placeholder="field.placeholder || undefined"
      rows="4"
      @update:model-value="$emit('update:modelValue', $event)"
    />

    <!-- The casts on these two carry what the v-else-if already guarantees.
         TypeScript cannot narrow a prop across a template branch, so the whole
         FormAnswer union is otherwise offered to a numeric / date input. -->
    <FormNumberInput
      v-else-if="field.type === 'number'"
      v-bind="input"
      :decimals="decimalPlaces(field)"
      :error-messages="numberErrors"
      :messages="numberNotes"
      :model-value="(modelValue as number | string | null)"
      @update:model-value="$emit('update:modelValue', $event)"
    />

    <AppDateInput
      v-else-if="field.type === 'date'"
      v-bind="input"
      :error-messages="errorMessages"
      :hint="field.help || undefined"
      :model-value="(modelValue as string | null)"
      @update:model-value="$emit('update:modelValue', $event)"
    />

    <AppSelect
      v-else-if="field.type === 'select' || field.type === 'multiselect'"
      v-bind="input"
      :chips="field.type === 'multiselect'"
      :error-messages="errorMessages"
      :hint="field.help || undefined"
      :items="items"
      :model-value="modelValue"
      :multiple="field.type === 'multiselect'"
      @update:model-value="$emit('update:modelValue', $event)"
    />

    <v-radio-group
      v-else-if="field.type === 'radio'"
      :aria-labelledby="labelId"
      :aria-required="ariaRequired"
      :error-messages="errorMessages"
      hide-details="auto"
      :hint="field.help || undefined"
      :model-value="modelValue"
      :name="fieldName"
      persistent-hint
      @update:model-value="$emit('update:modelValue', $event)"
    >
      <v-radio
        v-for="option in field.options ?? []"
        :key="String(option.value)"
        :label="option.label"
        :value="option.value"
      />
    </v-radio-group>

    <v-checkbox
      v-else-if="field.type === 'checkbox'"
      :aria-required="ariaRequired"
      :error-messages="errorMessages"
      hide-details="auto"
      :label="field.label"
      :messages="field.help || undefined"
      :model-value="!!modelValue"
      :name="fieldName"
      @update:model-value="$emit('update:modelValue', $event)"
    >
      <template #label>
        <span class="app-form-field__question">{{ field.label }}<span
          v-if="field.required"
          aria-hidden="true"
          class="text-error"
        >&nbsp;*</span></span>
      </template>
    </v-checkbox>

    <AppTextField
      v-else
      v-bind="input"
      :error-messages="htmlSafeErrors"
      :hint="htmlSafeHelp"
      :model-value="modelValue"
      :placeholder="field.placeholder || undefined"
      :type="field.type === 'email' ? 'email' : 'text'"
      @update:model-value="$emit('update:modelValue', $event)"
    />
  </div>
</template>

<style lang="scss" scoped>
/* However long the question is, all of it shows. */
.app-form-field__question {
  display: block;
  overflow-wrap: anywhere;
  white-space: pre-line;
}
</style>
