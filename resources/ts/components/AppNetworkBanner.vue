<template>
  <v-banner
    v-if="!online"
    color="warning"
    icon="wifi_off"
    :lines="lines"
    density="compact"
    class="app-network-banner"
  >
    <v-banner-text>
      {{ message }}
    </v-banner-text>
  </v-banner>
</template>

<script lang="ts">
import { defineComponent } from "vue"
import { useCapacitor } from "@/composables/useCapacitor"

export default defineComponent({
  name: "AppNetworkBanner",
  props: {
    message: {
      type: String,
      default: "You're offline. Some actions may not work until you reconnect.",
    },
  },
  setup() {
    const { online } = useCapacitor()
    return { online }
  },
  computed: {
    /**
     * Two lines on phones, one everywhere else.
     *
     * `lines` sets a -webkit-line-clamp, and at 390px this message needs
     * two lines, so clamping to one renders "You're offline. Some actions
     * may not work…" — the half that tells you what to do about it is the
     * half that gets cut.
     */
    lines(): "one" | "two" {
      return this.$vuetify.display.xs ? "two" : "one"
    },
  },
})
</script>

<style lang="scss" scoped>
// Sits in AdminLayout's layout item above the app bar. Before that it was in
// the page flow under the fixed app bar, so offline it was hidden entirely.
// Tinted so it stands out from the white app bar; the text stays on-surface.
// The tint sits on a solid surface so the page cannot show through it, and a
// little padding keeps the icon off the top edge.
.app-network-banner {
  background:
    linear-gradient(rgba(var(--v-theme-warning), 0.14), rgba(var(--v-theme-warning), 0.14)),
    rgb(var(--v-theme-surface));
  align-items: center;
  padding-block: 4px;

  // Vuetify pins the icon to the top, which overrides align-items: on a phone
  // the icon sat high beside two lines of text.
  :deep(.v-banner__prepend) {
    align-self: center;
  }
}
</style>
