<template>
  <!-- Every signed-in screen uses this layout, so it renders the Admin layout's
       chrome: top bar, side menu, and Log out. Before, it had none of them, so
       the only way between screens was typing a URL. Routes keep saying
       "Default" on purpose: a module route switched to "Admin" would land on
       an older kernel's bare AdminLayout (empty menu, dead Log out) in any
       project that updates its modules before its kernel. -->
  <admin-layout
    :brand="brand"
    :nav-items="navItems"
    :user-name="userName"
    @logout="logout"
  >
    <template #top>
      <app-impersonation-banner
        ref="impersonationBanner"
        :visible="$auth.impersonating"
        :impersonating-as="impersonatedName"
        :original-user="$auth.impersonator ?? ''"
        @stop="stopImpersonating"
      />
      <app-network-banner />
      <component
        :is="globalSearch"
        v-if="globalSearch"
      />
    </template>

    <slot />
  </admin-layout>
</template>

<script lang="ts">
import {defineAsyncComponent, defineComponent, markRaw} from "vue"
import AdminLayout from "@/layouts/AdminLayout.vue"
import AppNetworkBanner from "@/components/AppNetworkBanner.vue"
import AppImpersonationBanner from "@/components/AppImpersonationBanner.vue"
import {displayName} from "@/stores/user"
import {navEntries, visibleNavItems} from "@/navigation"
import {KERNEL_ROUTES} from "@/router/kernel-routes"

// The palette is mounted HERE, once, rather than per page: its open state is
// module-scoped so every button and the Cmd/Ctrl+K binding reach one instance,
// and a per-page mount would give each route its own hidden dialog.
//
// import.meta.glob, not a static import — modules/GlobalSearch may not be
// installed, and a static path to a missing file fails the whole Vite build
// rather than just this layout. Same idiom ItemListPage uses for the export
// button and LoginPage for SsoButtons.
const searchGlob = import.meta.glob("/modules/GlobalSearch/resources/ts/components/AppGlobalSearch.vue")
const searchPath = "/modules/GlobalSearch/resources/ts/components/AppGlobalSearch.vue"


export default defineComponent({
  components: {
    AdminLayout,
    AppNetworkBanner,
    AppImpersonationBanner,
  },
  data() {
    return {
      // markRaw: a component object stored in data() gets made reactive, which
      // Vue warns about at runtime — it deep-proxies the whole component
      // definition for no benefit, since it never changes after load.
      globalSearch: searchGlob[searchPath] ? markRaw(defineAsyncComponent(searchGlob[searchPath] as never)) : null,
      // GET /abilities: which server gates this user passes. Null until loaded.
      abilities: null as Record<string, boolean> | null,
    }
  },
  computed: {
    impersonatedName(): string {
      return displayName(this.$auth.user) ?? ""
    },
    brand(): string {
      return import.meta.env.VITE_APP_NAME || "App"
    },
    userName(): string {
      return displayName(this.$auth.user) ?? "Account"
    },
    navItems() {
      return visibleNavItems(this.$router, this.$auth, this.abilities)
    },
  },
  created() {
    // A different user (sign in, impersonation) passes different gates. A
    // function, not the "$auth.user.id" path: that path throws while signed out.
    this.$watch(() => this.$auth.user?.id, (id: number | undefined) => {
      this.abilities = null
      if (id) this.loadAbilities()
    }, {immediate: true})
  },
  methods: {
    async loadAbilities() {
      // Named, not only the defined gates: a super-admin let through by
      // Gate::before() has no defined gate to list.
      const names = [...new Set(navEntries().map(entry => entry.ability).filter((a): a is string => !!a))]
      const {status, data} = await this.$http.get("/abilities", {params: {names}}).catch((e: any) => e)
      // On failure gated entries stay hidden. The screens themselves still
      // enforce access, so a missing entry is the safe way to be wrong.
      if (status === 200) {
        this.abilities = data?.abilities ?? {}
      }
    },
    async logout() {
      await this.$auth.logout()
      // modules/Auth registers the login route. A project without it goes to
      // the root instead of throwing on an unknown route name.
      await this.$router.push(
        this.$router.hasRoute(KERNEL_ROUTES.LOGIN) ? {name: KERNEL_ROUTES.LOGIN} : "/",
      )
    },
    async stopImpersonating() {
      const response = await this.$auth.stopImpersonating()

      if (this.$error(response.status, response.data?.message)) {
        // Stop the banner's spinner; the session is unchanged and they are
        // still impersonating.
        (this.$refs.impersonationBanner as InstanceType<typeof AppImpersonationBanner>)?.setLoading(false)

        return
      }

      // Full reload rather than a route change. Everything currently mounted
      // was fetched as the impersonated user, and the identity behind the token
      // has just changed underneath it.
      window.location.reload()
    },
  },
})
</script>

<style scoped></style>
