<template>
  <!-- v-dialog, not the kernel's AppDialog: AppDialog drops a default slot, so
       the lightbox opened as an empty backdrop. -->
  <v-dialog
    v-model="proxy"
    fullscreen
  >
    <template #activator="{props}">
      <v-hover>
        <template #default="{ isHovering, props: hoverProps }">
          <AppFileImage
            v-if="fileId"
            class="module-clickable"
            :file-id="fileId"
            position="top center"
            v-bind="mergeProps(props, $attrs, hoverProps)"
          >
            <slot>
              <div
                :style="{opacity: isHovering ? 1 : 0}"
                class="d-flex w-100 justify-end module-fade"
              >
                <v-icon>open_in_full</v-icon>
              </div>
            </slot>
            <template #placeholder>
              <v-row
                align="center"
                class="fill-height ma-0"
                justify="center"
              >
                <v-progress-circular
                  color="black-lighten-5"
                  indeterminate
                />
              </v-row>
            </template>
          </AppFileImage>
        </template>
      </v-hover>
    </template>
    <template #default>
      <v-card
        class="flex flex-column justify-center"
        color="surface-variant"
      >
        <v-card-title class="d-flex">
          <v-spacer />
          <v-icon
            color="on-surface-variant"
            @click="proxy = false"
          >
            close
          </v-icon>
        </v-card-title>
        <v-card-text class="module-lightbox-stage">
          <!-- Guarded like the thumbnail above. fileId is optional, and without
               this the open dialog asked for /files/view/undefined. `large`,
               because the thumbnail is 250px and this fills the screen. -->
          <AppFileImage
            v-if="fileId"
            :file-id="fileId"
            image-size="large"
            max-height="calc(100vh - 75px)"
          >
            <template #placeholder>
              <v-row
                align="center"
                class="fill-height ma-0"
                justify="center"
              >
                <v-progress-circular
                  color="black-lighten-5"
                  indeterminate
                />
              </v-row>
            </template>
          </AppFileImage>
        </v-card-text>
      </v-card>
    </template>
  </v-dialog>
</template>

<script lang="ts" setup>
import AppFileImage from "@modules/Files/resources/ts/components/AppFileImage.vue"
import {useProxiedModel} from "@/composables/useProxy"
import {mergeProps} from "vue"

defineOptions({
  inheritAttrs: false,
})

const model = defineModel<boolean>({
  default: false,
})

const proxy = useProxiedModel(model, false)

withDefaults(defineProps<{
  fileId?: number,
}>(), {
  fileId: undefined,
})
</script>
<style scoped>

.module-clickable {
  cursor: pointer;
}

.module-fade {
  transition: opacity var(--v-module-motion-slow, 240ms) ease;
}

@media (prefers-reduced-motion: reduce) {
  .module-fade {
    transition: none;
  }
}

/* Fills the dialog below its toolbar and centers the image vertically. */
.module-lightbox-stage {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: calc(100vh - var(--v-module-lightbox-chrome-h, 75px));
}
</style>
