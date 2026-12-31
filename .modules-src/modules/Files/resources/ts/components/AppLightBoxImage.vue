<template>
  <app-dialog
    v-model="proxy"
    fullscreen
  >
    <template #activator="{props}">
      <v-hover>
        <template #default="{ isHovering, props: hoverProps }">
          <v-img
            v-if="fileId"
            class="module-clickable"
            :src="$file.url(fileId)"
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
          </v-img>
        </template>
      </v-hover>
    </template>
    <template #default>
      <v-card
        class="flex flex-column justify-center"
        color="surface-variant"
      >
        <v-card-title>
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
               this the open dialog asked for /files/view/undefined. -->
          <v-img
            v-if="fileId"
            :src="$file.url(fileId)"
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
          </v-img>
        </v-card-text>
      </v-card>
    </template>
  </app-dialog>
</template>

<script lang="ts" setup>
import AppDialog from "@/components/AppDialog.vue"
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
