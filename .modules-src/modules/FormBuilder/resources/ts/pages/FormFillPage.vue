<script lang="ts">
import {defineComponent} from "vue"
import AppRenderedForm from "@modules/FormBuilder/resources/ts/components/AppRenderedForm.vue"

export default defineComponent({
  name: "FormFillPage",
  components: {AppRenderedForm},
  props: {
    slug: {type: String, required: true},
  },
  data() {
    return {
      name: "",
    }
  },
  // The tab says which form this is. The route's own title shows until the form
  // has loaded, and stays if it cannot.
  head() {
    return this.name ? {title: this.name} : {}
  },
})
</script>

<template>
  <v-container class="d-flex justify-center">
    <v-card
      class="pa-6"
      max-width="640"
      width="100%"
    >
      <AppRenderedForm
        :slug="slug"
        @loaded="name = $event.name"
      />
    </v-card>
  </v-container>
</template>
