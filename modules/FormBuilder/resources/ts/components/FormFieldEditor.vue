<script lang="ts" setup>
import {computed, ref, watch} from "vue"
import AppSelect from "@/components/fields/AppSelect.vue"
import AppTextField from "@/components/fields/AppTextField.vue"
import FormChoicesEditor from "@modules/FormBuilder/resources/ts/components/FormChoicesEditor.vue"
import FormNumberInput from "@modules/FormBuilder/resources/ts/components/FormNumberInput.vue"
import {decimalPlaces} from "@modules/FormBuilder/resources/ts/composables/useForm"
import {
  FIELD_TYPES, hasChoices, hasPlaceholder, type EditorField,
} from "@modules/FormBuilder/resources/ts/utils/formSchema"

/**
 * One field of the form being built: a row that says what it is, and its
 * settings underneath once opened.
 *
 * No rules in the browser. The server checks the whole form in one pass and
 * names each problem's field, and a rule failing inside a closed row would stop
 * Save with nothing on screen to say why. `:rules="[]"` switches off the
 * 255-character default for the same reason, and a consent line can be longer.
 */
const field = defineModel<EditorField>({required: true})
const open = defineModel<boolean>("open", {required: true})

const props = defineProps<{
  index:        number
  count:        number
  /** This field's server errors, keyed by what they are about. */
  errors:       Record<string, string[]>
  /** People have already answered this form. */
  hasResponses: boolean
}>()

defineEmits<{
  move:   [to: number]
  remove: []
}>()

const DECIMALS = [
  {value: 0, title: "Whole numbers"},
  {value: 1, title: "1 (like 4.5)"},
  {value: 2, title: "2 (like 4.25)"},
]

const type = computed(() => FIELD_TYPES.find((t) => t.value === field.value.type) ?? FIELD_TYPES[0])
const title = computed(() => field.value.label.trim() || "Untitled field")
const bodyId = computed(() => `form-field-${field.value.uid}`)
const broken = computed(() => Object.keys(props.errors).length > 0)

// Settings are drawn the first time a row opens and kept after that, so a form
// with a hundred fields does not start by drawing several hundred inputs.
const opened = ref(open.value)
watch(open, (isOpen) => {
  opened.value ||= isOpen
}, {flush: "sync"})

const advanced = ref(false)
// An error on a setting that is tucked away has to bring it out.
watch(() => props.errors, (errors) => {
  if (Object.keys(errors).some((path) => path === "key" || path.endsWith(".value"))) advanced.value = true
}, {flush: "sync", immediate: true})
</script>

<template>
  <div
    class="field-editor"
    :data-field="field.uid"
  >
    <div class="d-flex align-center ga-1 pe-2">
      <button
        :aria-controls="bodyId"
        :aria-expanded="open"
        class="field-editor__toggle"
        type="button"
        @click="open = !open"
      >
        <v-icon
          class="text-medium-emphasis"
          :icon="type.icon"
        />
        <span class="field-editor__summary">
          <span class="text-body-large font-weight-medium">{{ title }}</span>
          <span class="text-body-small text-medium-emphasis">
            Field {{ index + 1 }} · {{ type.title }}<template v-if="field.required"> · Required</template>
          </span>
          <span
            v-if="broken"
            class="text-body-small text-error"
          >Needs a fix</span>
        </span>
        <v-icon :icon="open ? 'expand_less' : 'expand_more'" />
      </button>

      <v-btn
        :aria-label="`Move ${title} up`"
        data-move="up"
        :disabled="index === 0"
        icon="arrow_upward"
        size="small"
        variant="text"
        @click="$emit('move', index - 1)"
      />
      <v-btn
        :aria-label="`Move ${title} down`"
        data-move="down"
        :disabled="index === count - 1"
        icon="arrow_downward"
        size="small"
        variant="text"
        @click="$emit('move', index + 1)"
      />
    </div>

    <div
      v-if="opened"
      v-show="open"
      :id="bodyId"
      class="field-editor__body"
    >
      <v-row density="compact">
        <v-col
          cols="12"
          sm="7"
        >
          <AppTextField
            v-model="field.label"
            :error-messages="errors.label"
            label="Label"
            :rules="[]"
          />
        </v-col>
        <v-col
          cols="12"
          sm="5"
        >
          <AppSelect
            v-model="field.type"
            :error-messages="errors.type"
            :items="FIELD_TYPES"
            label="Type"
          />
        </v-col>

        <v-col
          v-if="hasChoices(field.type)"
          cols="12"
        >
          <FormChoicesEditor
            v-model="field.choices"
            :errors="errors"
            :show-values="advanced"
          />
        </v-col>

        <template v-if="field.type === 'number'">
          <v-col
            cols="6"
            sm="4"
          >
            <FormNumberInput
              v-model="field.min"
              :decimals="decimalPlaces(field)"
              :error-messages="errors.min"
              hide-details="auto"
              label="Smallest allowed"
            />
          </v-col>
          <v-col
            cols="6"
            sm="4"
          >
            <FormNumberInput
              v-model="field.max"
              :decimals="decimalPlaces(field)"
              :error-messages="errors.max"
              hide-details="auto"
              label="Largest allowed"
            />
          </v-col>
          <!-- Not v-model: a field saved before this setting existed shows the 2
               it has always had, and stores nothing until somebody picks. -->
          <v-col
            cols="12"
            sm="4"
          >
            <AppSelect
              :error-messages="errors.decimals"
              :items="DECIMALS"
              label="Decimal places"
              :model-value="decimalPlaces(field)"
              @update:model-value="field.decimals = $event"
            />
          </v-col>
        </template>

        <v-col
          cols="12"
          :sm="hasPlaceholder(field.type) ? 7 : 12"
        >
          <AppTextField
            v-model="field.help"
            hint="Small print under the field"
            label="Help text"
            :rules="[]"
          />
        </v-col>
        <v-col
          v-if="hasPlaceholder(field.type)"
          cols="12"
          sm="5"
        >
          <AppTextField
            v-model="field.placeholder"
            hint="Shown inside the field until someone types"
            label="Example answer"
            :rules="[]"
          />
        </v-col>

        <v-col
          v-if="advanced"
          cols="12"
        >
          <AppTextField
            v-model="field.key"
            :error-messages="errors.key"
            :hint="hasResponses && field.key
              ? 'Names this answer in the saved data. Changing it separates new answers from the ones already sent.'
              : 'Names this answer in the saved data. Leave it empty to make one from the label.'"
            label="Key"
            persistent-hint
            :rules="[]"
          />
        </v-col>
      </v-row>

      <div class="d-flex flex-wrap align-center ga-2 mt-2">
        <v-switch
          v-model="field.required"
          class="flex-grow-0 ps-2"
          color="primary"
          density="compact"
          hide-details
          :label="field.type === 'checkbox' ? 'Has to be ticked' : 'Required'"
        />
        <v-spacer />
        <v-btn
          :aria-expanded="advanced"
          size="small"
          variant="text"
          @click="advanced = !advanced"
        >
          {{ advanced ? 'Hide advanced' : 'Advanced' }}
        </v-btn>
        <v-btn
          :aria-label="`Remove ${title}`"
          color="error"
          prepend-icon="delete_outline"
          size="small"
          variant="text"
          @click="$emit('remove')"
        >
          Remove
        </v-btn>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.field-editor {
  border: thin solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;

  &__toggle {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: 12px;
    min-width: 0;
    padding: 12px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: start;

    &:hover {
      background: rgba(var(--v-theme-on-surface), var(--v-hover-opacity));
    }

    &:focus-visible {
      outline: 2px solid rgb(var(--v-theme-primary));
      outline-offset: -2px;
    }
  }

  &__summary {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  &__body {
    padding: 8px 12px 12px;
  }
}
</style>
