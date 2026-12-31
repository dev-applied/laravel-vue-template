<template>
  <v-dialog
    :max-width="width"
    :model-value="true"
    :persistent="persistent"
    eager
    @update:model-value="change"
    @keydown.esc="choose(undefined)"
  >
    <v-card tile>
      <v-toolbar
        v-if="!!title"
        :color="color"
        dark
        density="compact"
        flat
      >
        <v-icon
          v-if="!!icon"
          class="ml-4"
        >
          {{ icon }}
        </v-icon>
        <v-toolbar-title
          class="text-white"
          v-text="title"
        />
        <v-spacer />
        <v-icon
          v-if="showCancel"
          class="mr-4"
          icon="close"
          @click="choose(undefined)"
        />
      </v-toolbar>
      <v-card-text
        class="text-body-large text-body-large py-3"
        v-html="message"
      />
      <v-card-actions>
        <v-spacer />
        <v-btn
          v-if="Boolean(buttonFalseText)"
          :color="buttonFalseColor"
          :variant="buttonFalseFlat ? 'text' : undefined"
          @click="choose(false)"
        >
          {{ buttonFalseText }}
        </v-btn>
        <v-btn
          v-if="Boolean(buttonTrueText)"
          :color="buttonTrueColor"
          :variant="buttonTrueFlat ? 'text' : undefined"
          @click="choose(true)"
        >
          {{ buttonTrueText }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">

export default {
  props: {
    buttonTrueText: {
      type: String,
      default: 'Confirm'
    },
    buttonFalseText: {
      type: String,
      default: 'Cancel'
    },
    buttonTrueColor: {
      type: String,
      default: 'primary'
    },
    // No color by default: the text button then uses the normal text color.
    // 'grey' put Cancel at 2.7:1 on white, so it looked disabled.
    buttonFalseColor: {
      type: String,
      default: undefined
    },
    buttonFalseFlat: {
      type: Boolean,
      default: true
    },
    buttonTrueFlat: {
      type: Boolean,
      default: true
    },
    color: {
      type: String,
      default: 'warning'
    },
    icon: {
      type: String,
      default: 'warning'
    },
    message: {
      type: String,
      required: true
    },
    persistent: Boolean,
    title: {
      type: String,
      default: undefined
    },
    width: {
      type: Number,
      default: 450
    },
    showCancel: {
      type: Boolean,
      default: false
    }
  },
  emits: ['close'],
  mounted() {
    document.addEventListener('keyup', this.onEnterPressed)
  },
  unmounted() {
    document.removeEventListener('keyup', this.onEnterPressed)
  },
  methods: {
    onEnterPressed(e) {
      if (e.keyCode === 13) {
        e.stopPropagation()
        this.choose(true)
      }
    },
    choose(value) {
      this.$emit('close', value)
    },
    change() {
      this.$emit('close', false)
    }
  }
}
</script>
<style lang="scss" scoped>
.v-dialog .v-toolbar-title {
  min-width: calc(100% - 160px);
  // A title that names a record can run to several lines on a phone. Vuetify
  // gives the bar a fixed height, which cut off the first line and the last.
  overflow-wrap: anywhere;
  white-space: normal;
}

.v-dialog :deep(.v-toolbar__content) {
  height: auto !important;
  min-height: 48px;
  padding-block: 8px;
}
</style>
