<script lang="ts" setup>
import {computed} from "vue"

/**
 * Text in which an email address breaks after its @ and nowhere else. A browser
 * also breaks one at a hyphen, or in the middle of a word when a line is short.
 */
const props = defineProps<{text: string}>()

// Two groups, so split() keeps them: other text, "jane@", "example.com", other text.
const pieces = computed(() => props.text.split(/([^\s@]+@)([^\s@]+)/)
  .map((text, index) => ({text, whole: index % 3 !== 0}))
  .filter(({text}) => text))
</script>

<template>
  <span><span
    v-for="(piece, index) in pieces"
    :key="index"
    :class="{'form-answer-text__whole': piece.whole}"
  >{{ piece.text }}</span></span>
</template>

<style lang="scss" scoped>
/* Moves to the next line in one piece. One that is longer than a whole line
   still breaks, or it would run out of its column. */
.form-answer-text__whole {
  display: inline-block;
  max-width: 100%;
}
</style>
