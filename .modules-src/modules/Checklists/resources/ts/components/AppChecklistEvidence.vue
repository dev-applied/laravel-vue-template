<script lang="ts">
import {defineAsyncComponent, defineComponent, markRaw, type Component, type PropType} from "vue"

/**
 * Photo evidence for one checklist line: the upload field, or the photo alone
 * when `readonly`.
 *
 * Uploads through the Files module rather than owning an upload path of its
 * own — Checklists has no business storing files, and a project that has
 * already configured a disk, a scanner and a quota should not get a second,
 * unconfigured one because it installed a checklist.
 *
 * `import.meta.glob`, not a static import: modules/Files may not be installed,
 * and a static path to a missing file fails the whole Vite build rather than
 * just this component.
 */
const files = import.meta.glob("/modules/Files/resources/ts/components/AppFile{Upload,Image,Link}.vue")

// import.meta.glob hands back a LOADER, not a component: assigning it straight
// to `:is` renders the literal text "[object Promise]", which is exactly what
// the page showed. defineAsyncComponent turns the loader into a component;
// markRaw keeps Vue from deep-proxying the definition.
function fromFiles(name: string): Component | null {
  const loader = files[`/modules/Files/resources/ts/components/${name}.vue`]

  return loader ? markRaw(defineAsyncComponent(loader as never)) : null
}

export default defineComponent({
  name: "AppChecklistEvidence",
  props: {
    // `PropType<number | null>`: the value comes off a JSON response where an
    // unanswered item is null, and a bare `Number` prop types as
    // `number | undefined`, which will not accept it.
    modelValue: {type: Number as PropType<number | null>, default: null},
    label: {type: String, default: "Photo"},
    readonly: {type: Boolean, default: false},
  },
  // Emitted once the upload has finished, with the stored file's id, and with
  // null when the photo is taken off. The panel saves it straight away.
  emits: ["update:modelValue"],
  data() {
    return {
      uploader: fromFiles("AppFileUpload"),
      image: fromFiles("AppFileImage"),
      link: fromFiles("AppFileLink"),
      // The uploader drops a file over its own limit without a word. With no
      // limit here the server refuses it and says why.
      noLimit: Infinity,
    }
  },
})
</script>

<template>
  <component
    :is="link"
    v-if="readonly && modelValue && link && image"
    :file-id="modelValue"
    :aria-label="`Open the photo for ${label}`"
    class="d-inline-block"
  >
    <component
      :is="image"
      :file-id="modelValue"
      width="96"
      height="96"
      cover
      rounded
    />
  </component>
  <component
    :is="uploader"
    v-else-if="!readonly && uploader"
    class="uploader"
    :btn-attributes="{variant: 'tonal'}"
    label="Photo"
    button-title="photo"
    extra-info=""
    accept="image/*"
    :max-size="noLimit"
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event ?? null)"
  />
  <!-- For developers: photo evidence needs the Files module. Install it,
       or choose the evidence=none variant of Checklists. -->
  <p
    v-else-if="!readonly"
    class="text-body-small text-medium-emphasis mb-0"
  >
    Photo upload is not available.
  </p>
</template>

<style scoped lang="scss">
/* Phone cameras write long file names with no spaces. Unbroken, one pushed the
   remove button off the screen. */
.uploader {
  overflow-wrap: anywhere;
}
</style>
