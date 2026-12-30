<script lang="ts">
import {defineComponent} from "vue"

/**
 * Sticky warning shown for the whole of an impersonation session.
 *
 * The hazard it exists for: an impersonated session looks exactly like a real
 * one. Somebody forgets they are acting as another user, and then acts as that
 * user believing they are themselves. So this stays on screen the entire time
 * rather than being a toast that can be missed or dismissed.
 *
 * Owns its own loading state; the parent owns the API call.
 */
export default defineComponent({
  name: "AppImpersonationBanner",
  props: {
    visible: {type: Boolean, default: false},
    impersonatingAs: {type: String, default: ""},
    originalUser: {type: String, default: ""},
  },
  emits: ["stop"],
  data() {
    return {
      loading: false,
    }
  },
  computed: {
    /**
     * Two lines on phones, one everywhere else.
     *
     * `lines` sets a -webkit-line-clamp. At 390px the text needs two lines, so
     * clamping to one renders "Impersonating as…" — the name of the person you
     * are acting as, the single thing this banner exists to tell you, is the
     * part that gets cut.
     */
    lines(): "one" | "two" {
      return this.$vuetify.display.xs ? "two" : "one"
    },
  },
  methods: {
    onStop() {
      this.loading = true
      this.$emit("stop")
    },
    /** Let the parent stop the spinner if the call failed. */
    setLoading(value: boolean) {
      this.loading = value
    },
  },
})
</script>

<template>
  <v-banner
    v-show="visible"
    color="warning"
    icon="visibility"
    :lines="lines"
    density="compact"
    class="app-impersonation-banner"
  >
    <v-banner-text>
      <strong>Impersonating</strong>
      <template v-if="impersonatingAs">
        as <strong>{{ impersonatingAs }}</strong>
      </template>
      <!--
        Hidden below sm. The banner is one line and the phone width cannot hold
        both names — left in, it eats the space and truncates to
        "Impersonating as…", losing the one fact this banner exists to show.
        Who you are ACTING AS is what matters; who you signed in as is
        recoverable from the account menu.
      -->
      <span
        v-if="originalUser"
        class="d-none d-sm-inline"
      >
        (you are signed in as <strong>{{ originalUser }}</strong>)
      </span>
    </v-banner-text>
    <template #actions>
      <v-btn
        variant="tonal"
        :loading="loading"
        @click="onStop"
      >
        Stop impersonating
      </v-btn>
    </template>
  </v-banner>
</template>

<style lang="scss" scoped>
// AdminLayout holds it in a layout item above the app bar, so it stays on
// screen and pushes the bar down. It needs its own tint: a white banner over a
// white app bar did not stand out, and this banner is the only thing that
// tells an impersonation apart from a real session. The text stays on-surface.
// The tint sits on a solid surface: a see-through tint let the page scroll
// visibly behind the banner's text and button.
// Compact and one line, Vuetify gives it no vertical padding, so the button
// hung past the bottom edge and the icon touched the top. A little padding and
// centered rows put the icon, text and button on one line.
.app-impersonation-banner {
  background:
    linear-gradient(rgba(var(--v-theme-warning), 0.14), rgba(var(--v-theme-warning), 0.14)),
    rgb(var(--v-theme-surface));
  align-items: center;
  padding-block: 4px;

  // Vuetify pins the icon to the top and the actions to the bottom, which
  // overrides align-items; both are centered here.
  :deep(.v-banner__prepend),
  :deep(.v-banner-actions) {
    align-self: center;
  }

  :deep(.v-banner-actions) {
    margin-block: 0;
  }
}
</style>
