<template>
  <v-app>
    <app-messages />

    <!-- Banners that sit above the app bar (impersonation, offline). A layout
         item, not plain page flow: the app bar is fixed to the top, so a
         banner in the flow was drawn over it and hid the account menu. The
         item is as tall as the banners showing, and 0 when none is. -->
    <v-layout-item
      position="top"
      :size="topHeight"
      :model-value="topHeight > 0"
    >
      <div ref="top">
        <slot name="top" />
      </div>
    </v-layout-item>

    <v-app-bar
      :elevation="1"
      color="surface"
      density="comfortable"
    >
      <v-app-bar-nav-icon
        v-if="mdAndDown"
        ref="menuButton"
        :aria-label="drawer ? 'Close menu' : 'Open menu'"
        @click="drawer = !drawer"
        @keydown.esc="drawer = false"
      />

      <!-- No v-spacer after the title: it took half the free room, so on a
           phone the name was cut to "Laravel …" beside empty space. The title
           grows instead. A custom #brand should grow too (flex-grow-1). -->
      <slot name="brand">
        <v-app-bar-title class="font-weight-bold">
          {{ brand }}
        </v-app-bar-title>
      </slot>

      <slot name="app-bar-actions" />

      <slot name="user-menu">
        <v-menu>
          <template #activator="{ props: act }">
            <!-- An icon on narrow screens, where the name crowded out the
                 app name. The label still names the user. -->
            <v-btn
              v-if="smAndDown"
              v-bind="act"
              icon="account_circle"
              :aria-label="`Account menu for ${userName}`"
            />
            <v-btn
              v-else
              v-bind="act"
              variant="text"
              append-icon="expand_more"
            >
              {{ userName }}
            </v-btn>
          </template>
          <v-list density="compact">
            <!-- Only when there is a profile page to open. It was always shown
                 and emitted an event nothing listened to. -->
            <template v-if="profileTo">
              <v-list-item
                prepend-icon="account_circle"
                title="Profile"
                :to="profileTo"
              />
              <v-divider />
            </template>
            <v-list-item
              prepend-icon="logout"
              title="Log out"
              @click="$emit('logout')"
            />
          </v-list>
        </v-menu>
      </slot>
    </v-app-bar>

    <v-navigation-drawer
      v-model="drawer"
      :rail="rail && !mdAndDown"
      :permanent="!mdAndDown"
      :temporary="mdAndDown"
      @click.self="rail = false"
      @keydown.esc="mdAndDown && (drawer = false)"
    >
      <slot name="nav">
        <v-list
          v-if="navItems.length"
          density="compact"
          nav
        >
          <v-list-item
            v-for="item in navItems"
            :key="item.title"
            :prepend-icon="item.icon"
            :title="item.title"
            :to="item.to"
            :value="item.title"
          >
            <!-- The collapsed menu shows icons only, so name each on hover. -->
            <v-tooltip
              v-if="rail && !mdAndDown"
              activator="parent"
              location="end"
              :text="item.title"
            />
          </v-list-item>
        </v-list>
        <!--
          Says why it is empty instead of rendering a blank column. `navItems`
          defaults to [], so a project that has not passed it yet — every
          project on day one — gets a drawer with nothing in it and no clue
          that a prop is missing. The Dashboard on the same screen already
          explains its own empty state; this matches it.
        -->
        <p
          v-else-if="!rail"
          class="text-body-small text-medium-emphasis pa-4"
        >
          No navigation items. Pass a <code>nav-items</code> prop, or override
          the <code>#nav</code> slot.
        </p>
      </slot>

      <template
        v-if="!mdAndDown"
        #append
      >
        <v-divider />
        <v-list>
          <v-list-item
            :prepend-icon="rail ? 'chevron_right' : 'chevron_left'"
            :title="rail ? '' : 'Collapse'"
            :aria-label="rail ? 'Expand menu' : 'Collapse menu'"
            @click.stop="rail = !rail"
          />
        </v-list>
      </template>
    </v-navigation-drawer>

    <!-- No v-container here: every page wraps itself in one, and a second
         container doubled the page padding. -->
    <!-- inert while the phone menu is open: the page behind the backdrop
         cannot take focus, so Tab stays in the menu and the top bar. -->
    <v-main :inert="mdAndDown && drawer">
      <v-slide-x-reverse-transition mode="out-in">
        <span class="transition-wrapper">
          <app-error-boundary name="AdminLayout">
            <slot />
          </app-error-boundary>
        </span>
      </v-slide-x-reverse-transition>
    </v-main>

    <update-detector />
  </v-app>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from "vue"
import { useDisplay } from "vuetify"
import UpdateDetector from "@/components/UpdateDetector.vue"
import AppErrorBoundary from "@/components/AppErrorBoundary.vue"
import AppMessages from "@/components/AppMessages.vue"
import type { RouteLocationRaw } from "vue-router"

export interface NavItem {
  title: string
  icon?: string
  to:    RouteLocationRaw
}

export default defineComponent({
  components: {AppErrorBoundary,  AppMessages, UpdateDetector },
  props: {
    brand: {
      type:    String,
      default: "Admin",
    },
    userName: {
      type:    String,
      default: "Account",
    },
    navItems: {
      type:    Array as PropType<NavItem[]>,
      default: () => [],
    },
    /** Where Profile goes. Without it the user menu has no Profile item. */
    profileTo: {
      type:    [String, Object] as PropType<RouteLocationRaw | null>,
      default: null,
    },
  },
  emits: ["logout"],
  setup() {
    const { mdAndDown, smAndDown } = useDisplay()
    return { mdAndDown, smAndDown }
  },
  data() {
    return {
      // Closed on phones: a temporary drawer that starts open covers the page
      // on every load.
      drawer:      !this.mdAndDown,
      rail:        false,
      // Height of the banners above the app bar; sizes the layout item.
      topHeight:   0,
      topObserver: null as ResizeObserver | null,
    }
  },
  mounted() {
    const top = this.$refs.top as HTMLElement | undefined
    if (!top || typeof ResizeObserver === "undefined") return

    this.topObserver = markRaw(new ResizeObserver(() => {
      this.topHeight = top.offsetHeight
    }))
    this.topObserver.observe(top)
  },
  beforeUnmount() {
    this.topObserver?.disconnect()
  },
  watch: {
    // Closing the phone menu by any path (Escape, the backdrop, a menu choice)
    // returns focus to the button that opened it, instead of dropping it on the
    // page. A watcher, not the drawer's update event: Escape sets the value
    // directly and never fired that event.
    drawer(open: boolean) {
      if (!open && this.mdAndDown) {
        this.$nextTick(() => {
          ((this.$refs.menuButton as {$el?: HTMLElement} | undefined)?.$el)?.focus()
        })
      }
    },
  },
})
</script>

<style lang="scss" scoped>
.transition-wrapper {
  display: block;
}
</style>
