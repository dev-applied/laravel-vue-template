<script lang="ts">
import AppStatusBadge from "@/components/AppStatusBadge.vue"
import {defineAsyncComponent, defineComponent, markRaw, type PropType} from "vue"

// import.meta.glob, not a static import: the `evidence=none` variant DROPS this
// component, and a static path to a missing file fails the whole Vite build —
// which is exactly how that CI leg went red. A drop list has to be checked
// against everything that references the dropped file, not just its own test.
const evidenceGlob = import.meta.glob("/modules/Checklists/resources/ts/components/AppChecklistEvidence.vue")
const evidencePath = "/modules/Checklists/resources/ts/components/AppChecklistEvidence.vue"

interface Response {
  id: number
  label: string
  help: string | null
  status: string
  note: string | null
  file_id: number | null
  requires_evidence: boolean
  is_required: boolean
}

interface Checklist {
  id: number
  name: string
  status: string
  signed_by: string | null
  responses: Response[]
}

/**
 * One checklist, fillable. Drop it wherever the subject lives:
 *
 *   <AppChecklistPanel subject-type="vehicle" :subject-id="vehicle.id" />
 *
 * The module ships this rather than a page, because a checklist is always about
 * something — a vehicle, a site visit, a shipment — and the screen it belongs on
 * is the one already showing that thing.
 */
export default defineComponent({
  name: "AppChecklistPanel",
  // Registered, not only imported: an Options API component has to list it,
  // and the unused import failed the build ("defined but never used").
  components: {AppStatusBadge},
  props: {
    subjectType: {type: String, required: true},
    subjectId: {type: [Number, String] as PropType<number | string>, required: true},
    // The host page sets this when the user may not change the record (the
    // item page does for someone else's item). The panel then lists checklists
    // without Start, Complete, evidence or answer controls. The server does not
    // check this itself; see the module README.
    readonly: {type: Boolean, default: false},
  },
  data() {
    return {
      STATUS_MAP: {
        complete:   {color: "success", icon: "task_alt",  label: "Complete"},
        incomplete: {color: "warning", icon: "pending",   label: "Incomplete"},
      },
      checklists: [] as Checklist[],
      templates: [] as {id: number, name: string}[],
      outstanding: [] as string[],
      selectedTemplate: null as number | null,
      loading: false,
      busy: null as number | null,
      evidence: evidenceGlob[evidencePath]
        ? markRaw(defineAsyncComponent(evidenceGlob[evidencePath] as never))
        : null,
      answers: [
        {title: "Pass", value: "pass"},
        {title: "Fail", value: "fail"},
        {title: "N/A", value: "na"},
      ],
    }
  },
  async created() {
    await Promise.all([this.load(), this.loadTemplates()])
  },
  methods: {
    answerTitle(status: string | null): string {
      return this.answers.find(a => a.value === status)?.title ?? "Not answered"
    },
    answerColor(status: string | null): string | undefined {
      return ({pass: "success", fail: "error"} as Record<string, string>)[status ?? ""]
    },
    async load() {
      this.loading = true
      const response = await this.$http.get("/checklists", {
        params: {subject_type: this.subjectType, subject_id: this.subjectId},
      }).catch(e => e)
      this.loading = false

      if (this.$error(response.status, response.data?.message)) return

      this.checklists = response.data.data
    },
    async loadTemplates() {
      const response = await this.$http.get("/checklist-templates").catch(e => e)
      if (this.$error(response.status, response.data?.message)) return

      this.templates = response.data.data
    },
    async start() {
      if (!this.selectedTemplate) return

      const response = await this.$http.post("/checklists", {
        template_id: this.selectedTemplate,
        subject_type: this.subjectType,
        subject_id: this.subjectId,
      }).catch(e => e)

      if (this.$error(response.status, response.data?.message)) return

      this.selectedTemplate = null
      await this.load()
    },
    async answer(checklist: Checklist, item: Response, status: string) {
      this.busy = item.id
      const response = await this.$http
        .patch(`/checklists/${checklist.id}/responses/${item.id}`, {
          status, note: item.note, file_id: item.file_id,
        }).catch(e => e)
      this.busy = null

      if (this.$error(response.status, response.data?.message)) return

      Object.assign(checklist, response.data.data)
      this.outstanding = response.data.outstanding ?? []
    },
    async complete(checklist: Checklist) {
      const response = await this.$http.post(`/checklists/${checklist.id}/complete`).catch(e => e)

      // 422 here is not an error to shout about — it is the checklist telling
      // the user what is left, which is the whole point of listing every reason
      // rather than the first.
      if (response.status === 422) {
        this.outstanding = response.data.outstanding ?? []
        return
      }

      if (this.$error(response.status, response.data?.message)) return

      this.outstanding = []
      await this.load()
    },
  },
})
</script>

<template>
  <v-card :loading="loading">
    <v-card-title class="d-flex align-center flex-wrap ga-2">
      <span class="text-title-large">Checklists</span>
      <v-spacer />
      <template v-if="!readonly">
        <v-select
          v-model="selectedTemplate"
          class="module-field"
          :items="templates"
          item-title="name"
          item-value="id"
          density="compact"
          hide-details
          placeholder="Start a checklist…"
          aria-label="Choose a checklist template"
        />
        <v-btn
          color="primary"
          :disabled="!selectedTemplate"
          @click="start"
        >
          Start
        </v-btn>
      </template>
    </v-card-title>

    <v-divider />

    <v-card-text>
      <p
        v-if="!checklists.length && !loading"
        class="text-body-medium text-medium-emphasis mb-0"
      >
        No checklists have been started against this record yet.
      </p>

      <div
        v-for="checklist in checklists"
        :key="checklist.id"
        class="mb-6"
      >
        <div class="d-flex align-center flex-wrap ga-2 mb-2">
          <span class="text-title-large">{{ checklist.name }}</span>
          <AppStatusBadge
            :map="STATUS_MAP"
            size="small"
            :value="checklist.status"
          />
          <v-spacer />
          <v-btn
            v-if="checklist.status !== 'complete' && !readonly"
            color="success"
            variant="tonal"
            size="small"
            @click="complete(checklist)"
          >
            Complete
          </v-btn>
        </div>

        <v-alert
          v-if="outstanding.length"
          type="info"
          variant="tonal"
          density="compact"
          class="mb-3"
          role="status"
          aria-live="polite"
        >
          <ul class="ps-4 mb-0">
            <li
              v-for="reason in outstanding"
              :key="reason"
            >
              {{ reason }}
            </li>
          </ul>
        </v-alert>

        <v-list density="comfortable">
          <v-list-item
            v-for="item in checklist.responses"
            :key="item.id"
          >
            <v-list-item-title>
              {{ item.label }}
              <v-chip
                v-if="!item.is_required"
                size="x-small"
                label
                class="ms-2"
              >
                Optional
              </v-chip>
            </v-list-item-title>
            <v-list-item-subtitle v-if="item.help">
              {{ item.help }}
            </v-list-item-subtitle>

            <!-- Evidence sits in the row BODY, not in #append. Vuetify sizes
                 #append for small trailing adornments, so a full upload
                 control there takes the width from the title: an item with
                 requires_evidence collapsed its label to ~40px (vs ~306px
                 without) and truncated it to "Ext…", while the answer toggle
                 was squeezed until "N/A" clipped to "N". The row still
                 rendered, so nothing errored — it just became unreadable
                 exactly on the items a regulated checklist most needs read. -->
            <div
              v-if="evidence && item.requires_evidence && checklist.status !== 'complete' && !readonly"
              class="mt-2"
            >
              <component
                :is="evidence"
                v-model="item.file_id"
                label="Photo"
              />
            </div>

            <template #append>
              <div class="d-flex align-center ga-2">
                <!-- Read-only or complete: the chosen answer as a chip. A disabled
                     toggle drew the chosen answer in the same faded grey as the
                     others, so nobody could tell what was answered. v-show, not
                     v-if: the toggle carries click listeners. -->
                <v-chip
                  v-show="readonly || checklist.status === 'complete'"
                  :color="answerColor(item.status)"
                  size="small"
                  variant="tonal"
                >
                  {{ answerTitle(item.status) }}
                </v-chip>
                <v-btn-toggle
                  v-show="!(readonly || checklist.status === 'complete')"
                  :model-value="item.status"
                  density="compact"
                  variant="outlined"
                  divided
                  mandatory
                >
                  <v-btn
                    v-for="option in answers"
                    :key="option.value"
                    :value="option.value"
                    :disabled="busy === item.id"
                    size="small"
                    @click="answer(checklist, item, option.value)"
                  >
                    {{ option.title }}
                  </v-btn>
                </v-btn-toggle>
              </div>
            </template>
          </v-list-item>
        </v-list>
      </div>
    </v-card-text>
  </v-card>
</template>

<style scoped lang="scss">
/* Filter and toolbar fields. These were pinned to magic pixel widths — 170px
   here, 260px there — chosen against one screen and wrong at every breakpoint
   they were not measured at. They now grow into whatever space there is and
   stop at a readable maximum. */
.module-field {
  flex: 1 1 12rem;
  max-width: 18rem;
}
</style>
