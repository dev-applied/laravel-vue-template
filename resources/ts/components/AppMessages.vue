<template>
  <!-- Bottom left on a wide screen, so a toast never sits on a dialog's
       title, its close button, or the page header. Top on a phone, where
       dialogs open as bottom sheets with their buttons at the bottom. -->
  <div
    class="app-messages"
    :class="{'app-messages--bottom': !smAndDown}"
  >
    <v-row
      v-for="(message, index) in messages"
      :key="index + '-message'"
      no-gutters
    >
      <v-alert
        :type="message.type"
        class="mb-1"
        closable
      >
        {{ message.message }}
      </v-alert>
    </v-row>
  </div>
</template>

<script lang="ts">
import {defineComponent} from "vue"
import {mapState} from "pinia"
import {useDisplay, useLayout} from "vuetify"
import {useMessageStore} from "@/stores/message.ts"

export default defineComponent({
  setup() {
    const {mainRect} = useLayout()
    const {smAndDown} = useDisplay()

    return {
      mainRect,
      smAndDown,
    }
  },
  computed: {
    ...mapState(useMessageStore, ["messages"]),
    topOffset(): string {
      return `${this.mainRect.top}px`
    }
  },
})
</script>

<style
  lang="scss"
  scoped
>
.app-messages {
  position: fixed;
  top: calc(v-bind(topOffset) + 12px);
  left: calc(100% / 2);
  transform: translate(-50%, 0);
  max-width: 600px;
  width: 100%;
  z-index: 99000;

  &--bottom {
    top: auto;
    bottom: 16px;
    left: 16px;
    transform: none;
    max-width: 400px;
    width: calc(100% - 32px);
  }
}
</style>
