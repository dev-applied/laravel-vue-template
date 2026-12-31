import {createVuetify, type ThemeDefinition} from "vuetify"
import {aliases, md} from 'vuetify/iconsets/md'
import 'material-design-icons-iconfont/dist/material-design-icons.css'
import {VBtn} from 'vuetify/components/VBtn'
import {VMaskInput} from 'vuetify/labs/VMaskInput'

const lightTheme: ThemeDefinition = {
  dark: false,
  colors: {
    // APP COLORS
    primary: "#3066DA",
    'on-primary': "#FFFFFF",
    secondary: "#1D3E85",
    'on-secondary': "#FFFFFF",
    tertiary: "#495057",
    application: "#EFEFEF",

    // STANDARD COLORS
    // Each passes WCAG AA (4.5:1) as text on white, as text on Vuetify's tonal
    // tint, and as a fill under white text. The previous values (#f55a4e,
    // #00d3ee, #5cb860, #ffa21a) measured 3.3, 1.8, 2.5 and 2.0 on white, so
    // field errors, status chips, info notes and the delete button were hard
    // to read. A project restyling these should keep the same contrast.
    // The tint passes only over white: over the page's gray or a striped row it
    // dropped to 3.9 to 4.4:1. So tonal chips, buttons and alerts draw their
    // text in on-surface and keep the color for the tint and icon
    // (resources/scss/VChip.scss, VBtn.scss, VAlert.scss).
    accent: "#82B1FF",
    error: "#C62828",
    info: "#0369A1",
    success: "#1B7A2E",
    warning: "#A04A06",
  },
  variables: {}
}

export default createVuetify({
  components: {
    VMaskInput
  },
  theme: {
    defaultTheme: 'lightTheme',
    themes: {
      lightTheme
    }
  },
  // Don't forget to update shims-vue.d.ts when adding new aliases!
  aliases: {
    VBtnPrimary: VBtn,
    VBtnSecondary: VBtn,
    VBtnTertiary: VBtn,
  },
  icons: {
    defaultSet: 'md',
    aliases,
    sets: {
      md,
    },
  },
  defaults: {
    VBtnPrimary: {
      color: "primary",
      rounded: "lg",
      size: "large",
      variant: "flat",
    },
    VBtnSecondary: {
      color: "secondary",
      size: "large",
      variant: "outlined",
      rounded: 'lg',
      border: 'primary',
      style: 'border: thin solid rgb(var(--v-border-color));',
    },
    VBtnTertiary: {
      color: "secondary",
      size: "large",
      variant: "text",
      rounded: 'lg',
    },
    // No `counter: 255` default. It put "0 / 255" under every text field,
    // dropdown and number field, and under Password it showed the password's
    // length on screen. The 255-character rule stays.
    VTextField: {
      rules: [
        (value: string) => (String(value) ? String(value).length : 0) <= 255 || 'Max 255 characters'
      ]
    },
  },
  date: {
    formats: {
      date: "MM/DD/YYYY",
      datetime: "MM/DD/YYYY HH:mm",
      time: "HH:mm",
    },
  },
})
