<script lang="ts">
import {defineComponent} from "vue"
import AppTextField from "@/components/fields/AppTextField.vue"
import AppTextarea from "@/components/fields/AppTextarea.vue"

/** Public contact form. Available signed in or not. */
export default defineComponent({
  name: "ContactPage",
  components: {AppTextField, AppTextarea},
  data() {
    return {
      form: {name: "", email: "", subject: "", body: "", website: ""},
      errors: {} as Record<string, string[]>,
      sending: false,
      reference: null as string | null,
    }
  },
  computed: {
    /**
     * This page uses the Empty layout on purpose — the person who cannot log
     * in is exactly the person who needs to reach support, so it must render
     * with no app chrome and no auth. The cost is that a SIGNED-IN user
     * clicking Support is dropped out of the application with no nav, no app
     * bar and no way back. This is the way back, shown only to them.
     */
    signedIn(): boolean {
      return !!this.$auth.user
    },
  },
  watch: {
    // Watched, not read once in created(). Auth is bootstrapped by an async
    // GET /auth, so on a cold load of this page created() runs while the store
    // is still null and the prefill silently does nothing — which is how it
    // shipped: a signed-in user retyping the name and email we already had.
    "$auth.user": {
      immediate: true,
      handler(user: {first_name?: string, last_name?: string, email?: string} | null) {
        if (!user) return

        this.form.name  = [user.first_name, user.last_name].filter(Boolean).join(" ")
        this.form.email = user.email ?? ""
      },
    },
  },
  async created() {
    // The route carries no Authentication middleware — deliberately, so a
    // locked-out user can still reach it — which also means nothing has
    // populated the auth store by the time this renders. $auth.user is null
    // for a signed-in visitor unless we ask. A failure here is expected and
    // ignored: not being signed in is the normal case for this page.
    try {
      await this.$auth.loadUser()
    } catch {
      // Anonymous visitor. The form works exactly as it should.
    }
  },
  methods: {
    async submit() {
      this.sending = true
      this.errors = {}

      const response = await this.$http.post("/support/tickets", this.form).catch(e => e)
      this.sending = false

      if (response.status === 422) {
        this.errors = response.data.errors ?? {}

        return
      }
      if (this.$error(response.status, response.data?.message)) return

      this.reference = response.data.reference
    },
  },
})
</script>

<template>
  <v-container
    class="d-flex flex-column justify-center align-center ga-3 module-screen"
  >
    <div
      v-if="signedIn"
      class="d-flex module-form-width"
    >
      <v-btn
        variant="text"
        prepend-icon="arrow_back"
        :to="{name: 'dashboard'}"
      >
        Back to the app
      </v-btn>
    </div>

    <v-card
      class="module-form-width"
    >
      <template v-if="reference">
        <v-card-title tag="h1">
          Message received
        </v-card-title>
        <v-card-text>
          <p class="mb-2">
            Thanks — we will get back to you by email.
          </p>
          <p class="text-body-medium text-medium-emphasis">
            Your reference is <strong>{{ reference }}</strong>. Quote it if you
            need to follow up.
          </p>
        </v-card-text>
      </template>

      <template v-else>
        <v-card-title tag="h1">
          Contact support
        </v-card-title>
        <v-card-text>
          <AppTextField
            v-model="form.name"
            label="Your name"
            :error-messages="errors.name"
          />
          <AppTextField
            v-model="form.email"
            label="Email address"
            :error-messages="errors.email"
          />
          <AppTextField
            v-model="form.subject"
            label="Subject"
            :error-messages="errors.subject"
          />
          <AppTextarea
            v-model="form.body"
            label="How can we help?"
            :error-messages="errors.body"
            rows="5"
          />

          <!-- Honeypot: hidden from people, irresistible to form bots. Not
               type="hidden" — some bots skip those; off-screen is stickier. -->
          <input
            v-model="form.website"
            class="module-visually-hidden"
            type="text"
            name="website"
            tabindex="-1"
            autocomplete="off"
            aria-hidden="true"
          >
        </v-card-text>
        <v-card-actions>
          <v-btn
            block
            color="primary"
            :loading="sending"
            @click="submit"
          >
            Send
          </v-btn>
        </v-card-actions>
      </template>
    </v-card>
  </v-container>
</template>

<style scoped lang="scss">
/* The contact card and the back-button row above it must line up. Both carried
   a literal 560px, so widening one silently misaligned the other. */
.module-form-width {
  width: var(--v-module-form-width, 560px);
  max-width: 95vw;
}

/* A standalone screen that centers its card. The viewport fraction is a token
   so a host embedding this in a shorter shell can retune it. */
.module-screen {
  min-height: var(--v-module-screen-min-h, 100vh);
}

/* Honeypot. Off-screen rather than display:none, because a bot that skips
   hidden fields will happily fill one it can still see in the DOM. */
.module-visually-hidden {
  position: absolute;
  inset-inline-start: -9999px;
  width: 1px;
  height: 1px;
  overflow: hidden;
}
</style>
