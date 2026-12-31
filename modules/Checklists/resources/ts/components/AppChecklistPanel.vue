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
    // Lists the checklists without any controls, even for somebody who may
    // answer them. The panel already does this by itself for a user the server
    // would refuse (`canWrite`), so a host page rarely needs it.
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
      // What is still missing, by checklist id. One list for the whole panel
      // showed one checklist's gaps under every other one, finished or not.
      outstanding: {} as Record<number, string[]>,
      selectedTemplate: null as number | null,
      loading: false,
      failed: false,
      // From the server. False until it answers, so nobody is offered a control
      // that turns out to be refused.
      canWrite: false,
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
  computed: {
    writable(): boolean {
      return this.canWrite && !this.readonly
    },
  },
  watch: {
    // Only somebody who can start a checklist needs the list of templates.
    writable(writable: boolean) {
      if (writable) this.loadTemplates()
    },
  },
  async created() {
    await this.load()
  },
  methods: {
    editable(checklist: Checklist): boolean {
      return this.writable && checklist.status !== "complete"
    },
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
      this.failed = this.$error(response.status, response.data?.message)

      if (this.failed) return

      this.checklists = response.data.data
      this.canWrite = response.data.canWrite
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
      await this.save(checklist, item, {status})
    },
    // Called as soon as an upload finishes, so the photo is not lost when the
    // user leaves without answering.
    async savePhoto(checklist: Checklist, item: Response, fileId: number | null) {
      const saved = item.file_id
      item.file_id = fileId

      // The uploader shows the new photo already. Not saved, so put back what is.
      if (!await this.save(checklist, item, {file_id: fileId})) item.file_id = saved
    },
    // Sends only what changed. Sending the whole line back would let an answer
    // overwrite a photo saved a moment earlier, and the other way round.
    async save(checklist: Checklist, item: Response, changes: Partial<Response>): Promise<boolean> {
      this.busy = item.id
      const response = await this.$http
        .patch(`/checklists/${checklist.id}/responses/${item.id}`, changes)
        .catch(e => e)
      this.busy = null

      if (this.$error(response.status, response.data?.message)) return false

      // This line only: a save on another line may still be on its way.
      Object.assign(item, response.data.data.responses.find((r: Response) => r.id === item.id))
      this.outstanding[checklist.id] = response.data.outstanding ?? []

      return true
    },
    async complete(checklist: Checklist) {
      const response = await this.$http.post(`/checklists/${checklist.id}/complete`).catch(e => e)

      // 422 here is not an error to shout about — it is the checklist telling
      // the user what is left, which is the whole point of listing every reason
      // rather than the first.
      if (response.status === 422) {
        this.outstanding[checklist.id] = response.data.outstanding ?? []
        return
      }

      if (this.$error(response.status, response.data?.message)) return

      this.outstanding[checklist.id] = []
      await this.load()
    },
  },
})
</script>

<template>
  <v-card :loading="loading">
    <v-card-title class="d-flex align-center flex-wrap ga-2">
      <!-- Its own row on a phone, so the picker and Start fit side by side. -->
      <span :class="['text-title-large', {'w-100': $vuetify.display.xs}]">Checklists</span>
      <v-spacer class="d-none d-sm-block" />
      <template v-if="writable">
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
        {{ failed ? "The checklists could not be loaded." : "No checklists have been started against this record yet." }}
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
            v-if="editable(checklist)"
            color="success"
            variant="tonal"
            size="small"
            @click="complete(checklist)"
          >
            Complete
          </v-btn>
        </div>

        <v-alert
          v-if="outstanding[checklist.id]?.length"
          type="info"
          variant="tonal"
          density="compact"
          class="mb-3"
          role="status"
          aria-live="polite"
        >
          <ul class="ps-4 mb-0">
            <li
              v-for="reason in outstanding[checklist.id]"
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
            class="py-3"
          >
            <!-- The answer sits beside the question while both fit, and below it
                 on a phone. Not in #append: Vuetify never wraps that slot, so
                 the question was squeezed to a few letters instead. -->
            <div class="d-flex flex-wrap align-center ga-2">
              <div class="question">
                <v-list-item-title class="text-wrap">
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
                <v-list-item-subtitle
                  v-if="item.help"
                  class="help"
                >
                  {{ item.help }}
                </v-list-item-subtitle>
              </div>

              <!-- Read-only or complete: the chosen answer as a chip. A disabled
                   toggle drew the chosen answer in the same faded grey as the
                   others, so nobody could tell what was answered. v-show, not
                   v-if: the toggle carries click listeners. It shows the saved
                   answer, so a refused one does not look accepted. -->
              <v-chip
                v-show="!editable(checklist)"
                :color="answerColor(item.status)"
                size="small"
                variant="tonal"
              >
                {{ answerTitle(item.status) }}
              </v-chip>
              <v-btn-toggle
                v-show="editable(checklist)"
                :model-value="item.status"
                :class="{'w-100': $vuetify.display.xs}"
                :density="$vuetify.display.xs ? 'default' : 'compact'"
                variant="outlined"
                divided
                mandatory
                @update:model-value="answer(checklist, item, $event)"
              >
                <v-btn
                  v-for="option in answers"
                  :key="option.value"
                  :class="{'flex-grow-1': $vuetify.display.xs}"
                  :value="option.value"
                  :disabled="busy === item.id"
                  size="small"
                >
                  {{ option.title }}
                </v-btn>
              </v-btn-toggle>
            </div>

            <component
              :is="evidence"
              v-if="evidence && (item.file_id || (item.requires_evidence && editable(checklist)))"
              class="mt-2"
              :label="item.label"
              :model-value="item.file_id"
              :readonly="!editable(checklist)"
              @update:model-value="savePhoto(checklist, item, $event)"
            />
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

.question {
  flex: 1 1 12rem;
  min-width: 0;

  /* On a phone every answer goes below its question. Left to wrap by itself, a
     short one stayed beside it and a long one did not. */
  @media (max-width: 599.98px) {
    flex-basis: 100%;
  }
}

/* Vuetify cuts a list subtitle off after its first line. */
.help {
  display: block;
}
</style>
