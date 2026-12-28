<template>
  <!-- At the bottom of the page area, beside the side menu rather than on
       it (mainRect gives the menu's width). At the top they covered a
       dialog's title and close button and the page header, and at the bottom
       left of the window they covered the menu. -->
  <div class="app-messages">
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
import {useLayout} from "vuetify"
import {useMessageStore} from "@/stores/message.ts"

export default defineComponent({
  setup() {
    const {mainRect} = useLayout()

    return {
      mainRect,
    }
  },
  computed: {
    ...mapState(useMessageStore, ["messages"]),
    leftOffset(): string {
      return `${this.mainRect.left}px`
    },
    bottomOffset(): string {
      return `${this.mainRect.bottom}px`
    },
  },
})
</script>

<style
  lang="scss"
  scoped
>
.app-messages {
  position: fixed;
  bottom: calc(v-bind(bottomOffset) + 16px);
  left: calc(v-bind(leftOffset) + 16px);
  max-width: 400px;
  width: calc(100% - v-bind(leftOffset) - 32px);
  z-index: 99000;
}
</style>
