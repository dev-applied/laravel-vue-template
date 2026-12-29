<script lang="ts">
import AppPageHeader from "@/components/AppPageHeader.vue"
import {defineComponent} from "vue"
import AppSettingField from "@modules/Settings/resources/ts/components/AppSettingField.vue"
import AppEmptyState from "@/components/AppEmptyState.vue"
import useSettings, {type SettingGroup} from "@modules/Settings/resources/ts/composables/useSettings"

export default defineComponent({
  name: "SettingsPage",
  components: {AppPageHeader, AppSettingField, AppEmptyState},
  setup() {
    return useSettings()
  },
  data() {
    return {
      // The same union AppSettingField's modelValue prop declares. `unknown`
      // is assignable to nothing, so every v-model onto a field was an error.
      form: {} as Record<string, string | number | boolean | object | null>,
      tab:  null as string | null,
    }
  },
  watch: {
    groups: {
      handler(groups: SettingGroup[]) {
        // Rebuilt from the server's echo after every save — that is what
        // re-masks a secret the user just replaced.
        const next: Record<string, string | number | boolean | object | null> = {}
        for (const group of groups) {
          for (const field of group.settings) next[field.key] = field.value
        }
        this.form = next
        this.tab ??= groups[0]?.group ?? null
      },
      immediate: true,
    },
  },
  mounted() {
    this.fetch()
  },
  methods: {
    submit() {
      this.save({...this.form})
    },
  },
})
</script>

<template>
  <v-container>
    <AppPageHeader title="Settings">
      <template #actions>
        <!-- Hidden, not disabled, when the read was refused. A greyed-out Save
             on a page that just said "you cannot read the settings" invites the
             user to try, and implies the refusal might be temporary. It is
             hidden on an empty page too: there is nothing to save. -->
        <v-btn
          v-if="!forbidden && groups.length"
          color="primary"
          :disabled="!loaded"
          :loading="saving"
          prepend-icon="save"
          variant="flat"
          @click="submit"
        >
          Save
        </v-btn>
      </template>
    </AppPageHeader>

    <v-card>
      <v-progress-linear
        v-show="loading"
        indeterminate
      />

      <!--
        Settings are registry-driven, so a project that has registered none —
        every project on day one — otherwise gets a card containing an empty
        tab strip and nothing else, with no indication that registering is the
        missing step.
      -->
      <!--
        Refused, not empty. Without this branch the page renders "No settings
        registered yet" over a 403 — telling the user nothing is configured
        when the truth is that they may not see it.
      -->
      <AppEmptyState
        v-if="!loading && forbidden"
        icon="lock"
        title="You cannot read the settings"
        description="Ask an administrator for access."
      />

      <!-- For developers: register settings from a service provider with
           SettingRegistry::add(). -->
      <AppEmptyState
        v-else-if="!loading && !groups.length"
        icon="tune"
        title="No settings yet"
        description="There is nothing to configure here yet."
      />

      <v-tabs
        v-if="groups.length"
        v-model="tab"
        show-arrows
      >
        <v-tab
          v-for="group in groups"
          :key="group.group"
          :value="group.group"
        >
          {{ group.group }}
        </v-tab>
      </v-tabs>

      <v-divider />

      <v-tabs-window v-model="tab">
        <v-tabs-window-item
          v-for="group in groups"
          :key="group.group"
          :value="group.group"
        >
          <v-card-text>
            <v-row>
              <v-col
                v-for="field in group.settings"
                :key="field.key"
                cols="12"
                md="6"
              >
                <AppSettingField
                  v-model="form[field.key]"
                  :field="field"
                />
              </v-col>
            </v-row>
          </v-card-text>
        </v-tabs-window-item>
      </v-tabs-window>
    </v-card>
  </v-container>
</template>
