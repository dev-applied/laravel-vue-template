<template>
  <component
    :is="button ? VBtn : 'a'"
    :href="url"
    rel="noopener"
    target="_blank"
    @click="follow"
  >
    <template
      v-if="$slots.default"
      #default
    >
      <slot />
    </template>
  </component>
</template>

<script lang="ts" setup>
import {useEventListener, useIntervalFn} from "@vueuse/core"
import {VBtn} from "vuetify/components/VBtn"
import useFileLink from "@modules/Files/resources/ts/composables/useFileLink"
import {openFile, readyFileLink} from "@modules/Files/resources/ts/file"

/**
 * A link to a stored file, by file id. A picture opens in a new tab and any
 * other file is saved. An <a> by default; `button` makes it a v-btn, which takes
 * every v-btn prop except `href`.
 */
const props = withDefaults(defineProps<{
  fileId: number
  /** One of File::SIZES, or "original". Not `size`, which belongs to v-btn. */
  imageSize?: string
  button?: boolean
}>(), {
  imageSize: "original",
  button: false,
})

const {url, denied, load} = useFileLink(() => props.fileId, () => props.imageSize)

// Replaces the link before it runs out, so "open in new tab" and "copy link"
// work on a page left open. load() asks the server only when it has to. Short
// checks rather than one long timer: timers stop while a laptop sleeps. A file
// this user may not open is not asked for again until somebody clicks.
const keepFresh = () => {
  if (!document.hidden && !denied.value) {
    load()
  }
}
useIntervalFn(keepFresh, 30_000)
useEventListener(document, "visibilitychange", keepFresh)

async function follow(event: MouseEvent) {
  if (url.value && url.value === readyFileLink(props.fileId, props.imageSize)) {
    return
  }

  // Ran out since the last check, or never arrived. openFile() reports a refusal.
  event.preventDefault()
  await openFile(props.fileId, props.imageSize)
  if (readyFileLink(props.fileId, props.imageSize)) {
    load()
  }
}
</script>
