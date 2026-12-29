<template>
  <!-- persistent-placeholder keeps the label floated above the field with
       "mm/dd/yyyy" inside it, the way Vuetify draws its own type="date". The
       mask is lazy: it formats while the user types and adds nothing to an
       empty field. A non-lazy mask always wrote __/__/____ into the input, so a
       resting label was drawn over it, an empty field showed __/__/____ or
       mm/dd/yyyy depending on whether it had been touched, and Vue and the mask
       kept overwriting each other ("Element value was changed outside of
       mask"). -->
  <v-text-field
    ref="dateInput"
    :counter="false"
    :error-messages="allErrors"
    :focused="menu || isFocused"
    :model-value="maskedDate"
    :prepend-inner-icon="prependInnerIcon"
    label="Date"
    persistent-placeholder
    placeholder="mm/dd/yyyy"
    @blur="handleBlur"
    @focus="isFocused = true"
    @click:clear="clearDate"
    @click:prepend-inner="toggleMenu"
  >
    <v-menu
      v-model="menu"
      :close-on-content-click="false"
      :open-on-click="false"
      activator="parent"
      min-width="0"
    >
      <v-date-picker
        v-model="datePickerModel"
        hide-header
        @mousedown="e => e.preventDefault()"
      />
    </v-menu>
  </v-text-field>
</template>

<script lang="ts">
import {calendarDateToLocal} from "@/utils/calendarDate"
import {IMask} from 'vue-imask'
import type {PropType} from "vue"

export default {
  props: {
    modelValue: {
      // Nullable: a date column is nullable far more often than not, so every
      // caller binding `form.due_date` (string | null) failed the check and had
      // to coerce at the call site.
      type: String as PropType<string | null>,
      default: '',
    },
    prependInnerIcon: {
      type: String,
      default: '$calendar',
    },
    // A prop, not a fallthrough attribute: as an attribute it replaced this
    // field's own "Invalid date" message, so a form passing getErrors() (an
    // empty array until a 422) hid that message for good.
    errorMessages: {
      type: [String, Array] as PropType<string | string[]>,
      default: () => [],
    },
  },
  emits: ['update:modelValue'],
  data() {
    return {
      maskedDate: '',
      dateError: '',
      mask: null as any,
      menu: false,
      isFocused: false,
      isUpdatingFromMask: false,
      keepTypedOnce: false,
    }
  },
  computed: {
    allErrors(): string[] {
      const passed = Array.isArray(this.errorMessages) ? this.errorMessages : [this.errorMessages]

      return [this.dateError, ...passed].filter(Boolean) as string[]
    },
    datePickerModel: {
      get() {
        // Local midnight of that day. new Date(iso) is midnight UTC, so the
        // calendar highlighted the day before in any zone behind UTC.
        return calendarDateToLocal(this.toIsoString(this.maskedDate))
      },
      set(value: Date | null) {
        if (!value) {
          this.maskedDate = ''
          if (this.mask) {
            this.mask.value = ''
          }
          this.menu = false
          this.$emit('update:modelValue', '')

          return
        }

        const iso = this.dateToIso(value)
        const formatted = this.isoToMasked(iso)
        this.maskedDate = formatted
        if (this.mask) {
          this.isUpdatingFromMask = true
          this.mask.value = formatted
          this.isUpdatingFromMask = false
        }
        this.menu = false
        this.dateError = ''
        this.$emit('update:modelValue', iso)
      },
    },
  },
  watch: {
    modelValue: {
      immediate: true,
      handler(newVal: string) {
        if (this.isUpdatingFromMask) {
          return
        }

        // A rejected date empties the model but keeps what the user typed on
        // screen beside the error, so they can correct it instead of retyping.
        // One time only: a later reset from the parent still clears the field.
        if (this.keepTypedOnce && !newVal) {
          this.keepTypedOnce = false

          return
        }
        this.keepTypedOnce = false
        this.dateError = ''

        const formatted = this.isoToMasked(newVal)
        this.maskedDate = formatted

        if (this.mask) {
          this.isUpdatingFromMask = true
          this.mask.value = formatted
          this.isUpdatingFromMask = false
        }
      },
    },
  },
  mounted() {
    this.createMask()
  },
  methods: {
    isoToMasked(date: string | null | undefined): string {
      if (!date) {
        return ''
      }

      const cleaned = date.toString().split('T')[0]
      const [year, month, day] = cleaned.split('-')

      if (!year || !month || !day) {
        return ''
      }

      return `${month.padStart(2, '0')}/${day.padStart(2, '0')}/${year}`
    },
    maskedToParts(date: string | null | undefined): { month: number; day: number; year: number } | null {
      if (!date) {
        return null
      }

      const raw = date.replace(/_/g, '')
      const [monthStr, dayStr, yearStr] = raw.split('/')

      if (!monthStr || !dayStr || !yearStr) {
        return null
      }

      if (monthStr.length !== 2 || dayStr.length !== 2 || yearStr.length !== 4) {
        return null
      }

      const month = Number(monthStr)
      const day = Number(dayStr)
      const year = Number(yearStr)

      if (!month || !day || !year) {
        return null
      }

      return {month, day, year}
    },
    toIsoString(masked: string | null | undefined): string {
      const parts = this.maskedToParts(masked)

      if (!parts) {
        return ''
      }

      const {month, day, year} = parts
      const date = new Date(year, month - 1, day)

      if (Number.isNaN(date.getTime())) {
        return ''
      }

      if (
        date.getFullYear() !== year ||
        date.getMonth() + 1 !== month ||
        date.getDate() !== day
      ) {
        return ''
      }

      const isoMonth = `${month}`.padStart(2, '0')
      const isoDay = `${day}`.padStart(2, '0')

      return `${year}-${isoMonth}-${isoDay}`
    },
    dateToIso(date: Date): string {
      const year = date.getFullYear()
      const month = `${date.getMonth() + 1}`.padStart(2, '0')
      const day = `${date.getDate()}`.padStart(2, '0')

      return `${year}-${month}-${day}`
    },
    async handleBlur() {
      this.isFocused = false
      await this.$nextTick()
      this.validateDate()
    },
    validateDate() {
      this.dateError = ''

      // No digit means empty, not invalid: an optional date erased with
      // Backspace used to show "Invalid date" on a blank field. (A leftover "/"
      // or "_" from the mask is not a date either.)
      if (!this.maskedDate || !/\d/.test(this.maskedDate)) {
        this.$emit('update:modelValue', '')

        return
      }

      const iso = this.toIsoString(this.maskedDate)

      if (!iso) {
        this.dateError = 'Invalid date. Please enter a correct date (mm/dd/yyyy).'
        this.keepTypedOnce = true
        this.$emit('update:modelValue', '')
        // If the model was already empty, no watcher runs to use the flag.
        this.$nextTick(() => {
          this.keepTypedOnce = false
        })

        return
      }

      this.dateError = ''
      this.$emit('update:modelValue', iso)
    },
    // The calendar icon opened the picker even in a read-only or disabled form
    // (on an item the user could not edit, picking a day filled the field).
    // Vuetify marks the input itself, so that is what decides.
    toggleMenu() {
      const input = (this.$refs.dateInput as any)?.$el?.querySelector('input') as HTMLInputElement | null
      if (input?.readOnly || input?.disabled) {
        return
      }
      this.menu = !this.menu
    },
    clearDate() {
      this.maskedDate = ''
      if (this.mask) {
        this.isUpdatingFromMask = true
        this.mask.value = ''
        this.isUpdatingFromMask = false
      }
      this.dateError = ''
      this.$emit('update:modelValue', '')
    },
    createMask() {
      const input = (this.$refs.dateInput as any)?.$el?.querySelector('input') as HTMLInputElement | null

      if (!input) {
        return
      }

      this.mask = IMask(input, {
        mask: 'MM/DD/YYYY',
        lazy: true,
        overwrite: false,
        blocks: {
          MM: {
            mask: IMask.MaskedRange,
            from: 1,
            to: 12,
            autofix: 'pad',
          },
          DD: {
            mask: IMask.MaskedRange,
            from: 1,
            to: 31,
            autofix: 'pad',
          },
          YYYY: {
            mask: IMask.MaskedRange,
            from: 1900,
            to: 2100,
            autofix: false,
          },
        },
        placeholderChar: '_',
      })

      this.mask.on('accept', () => {
        this.isUpdatingFromMask = true
        this.maskedDate = this.mask.value
        this.isUpdatingFromMask = false
        // Erased: drop an "Invalid date" from the last blur now, not when the
        // field next loses focus.
        if (!/\d/.test(this.mask.value)) {
          this.dateError = ''
        }
      })

      this.mask.on('complete', () => {
        const iso = this.toIsoString(this.mask.value)

        if (iso) {
          this.dateError = ''
          this.$emit('update:modelValue', iso)
        }
      })

      if (this.modelValue) {
        const formatted = this.isoToMasked(this.modelValue)
        this.isUpdatingFromMask = true
        this.mask.value = formatted
        this.maskedDate = this.mask.value
        this.isUpdatingFromMask = false
      }
    },
  },
}
</script>
