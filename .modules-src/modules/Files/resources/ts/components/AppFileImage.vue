<template>
  <v-img
    :min-height="failed ? 48 : undefined"
    :src="src"
    @error="renew"
    @load="renewed = false"
  >
    <template
      v-if="$slots.default"
      #default
    >
      <slot />
    </template>
    <!-- v-img shows this while loading and, having no error slot, on failure. -->
    <template #placeholder>
      <div
        v-if="failed"
        class="d-flex fill-height align-center justify-center"
      >
        <v-icon
          aria-label="This image could not be loaded"
          role="img"
          title="This image could not be loaded"
        >
          broken_image
        </v-icon>
      </div>
      <slot
        v-else
        name="placeholder"
      />
    </template>
  </v-img>
</template>

<script lang="ts" setup>
import {computed, ref, watch} from "vue"
import useFileLink from "@modules/Files/resources/ts/composables/useFileLink"

/**
 * A stored picture, by file id. Takes every v-img prop except `src`.
 *
 * A picture already on screen stays there when its link runs out. One that
 * fails to load asks for a new link, which is what an expired link looks like.
 */
const props = withDefaults(defineProps<{
  fileId?: number | null
  /** One of File::SIZES, or "original". */
  imageSize?: string
}>(), {
  fileId: undefined,
  imageSize: "thumbnail",
})

const {url, failed, load} = useFileLink(() => props.fileId, () => props.imageSize)

// v-img loads again only when its src changes, and two links issued within one
// second are identical. What follows # is never sent, so the signature holds.
const attempt = ref(0)
const src = computed(() => url.value && attempt.value ? `${url.value}#${attempt.value}` : url.value)

let renewed = false
watch([() => props.fileId, () => props.imageSize], () => {
  renewed = false
  attempt.value = 0
})

async function renew() {
  // One new link per failure: a second one will not fix a file that is broken.
  if (renewed) {
    failed.value = true
    return
  }
  renewed = true

  const refused = url.value
  await load(refused)
  if (!failed.value && url.value === refused) {
    attempt.value++
  }
}
</script>
