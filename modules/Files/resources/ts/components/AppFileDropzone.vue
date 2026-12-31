<template>
  <div class="text-left">
    <div
      :class="label ? 'mb-2' : null"
      class="d-flex ga-4 align-center justify-space-between"
    >
      <div class="label">
        {{ label }}<span
          v-if="required"
          class="text-error"
        >*</span>
      </div>
    </div>
    <div class="dropzone">
      <div
        id="dropzoneWrapper"
        ref="dropzoneWrapper"
        :class="{
          'dropzone__wrapper--active': active,
          'dropzone__wrapper--disabled': disabled,
        }"
        class="dropzone__wrapper"
        @mouseleave="blurDrop"
        @mouseover="hover"
        @dragenter.prevent="toggleActive"
        @dragleave.prevent="toggleActive"
        @drop.prevent="drop"
        @dragover.prevent
      >
        <!-- Placeholder content -->
        <template v-if="!files.length">
          <svg
            class="transition-all decoration-neutral-150 ease-linear"
            data-v-bf5656ce=""
            fill="none"
            height="60"
            viewBox="0 0 24 24"
            width="60"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M22 7.81v6.09l-1.63-1.4c-.78-.67-2.04-.67-2.82 0l-4.16 3.57c-.78.67-2.04.67-2.82 0l-.34-.28c-.71-.62-1.84-.68-2.64-.14l-4.92 3.3-.11.08c-.37-.8-.56-1.75-.56-2.84V7.81C2 4.17 4.17 2 7.81 2h8.38C19.83 2 22 4.17 22 7.81Z"
              data-v-bf5656ce=""
              fill="currentColor"
              opacity=".4"
            />
            <path
              d="M9.001 10.381a2.38 2.38 0 1 0 0-4.76 2.38 2.38 0 0 0 0 4.76ZM21.999 13.899v2.29c0 3.64-2.17 5.81-5.81 5.81h-8.38c-2.55 0-4.39-1.07-5.25-2.97l.11-.08 4.92-3.3c.8-.54 1.93-.48 2.64.14l.34.28c.78.67 2.04.67 2.82 0l4.16-3.57c.78-.67 2.04-.67 2.82 0l1.63 1.4Z"
              data-v-bf5656ce=""
              fill="currentColor"
            />
          </svg>
          <div class="titles">
            <h1 class="m-0 text-primary">
              {{ multiple ? "Drop your files here or click to select" : "Drop your file here or click to select" }}
            </h1>
          </div>
        </template>
        <!-- File Preview -->
        <div
          v-else-if="!props.withoutPreview"
          class="preview-container"
        >
          <div
            v-for="file in files"
            :key="file.id"
            :class="{
              preview__multiple: multiple,
              preview__file: !file.type.includes('image/'),
            }"
            class="preview"
          >
            <p
              v-if="file.refused"
              class="ma-0 pa-4 text-center"
            >
              A file is attached that you cannot open.
            </p>
            <v-img
              v-else-if="file.src && isImageFile(file)"
              :src="file.src"
            />
            <AppFileImage
              v-else-if="isImageFile(file)"
              :file-id="file.id"
            />
            <svg
              v-if="file.name.split('.').pop() === 'xls'"
              class="icon icon-tabler icons-tabler-outline icon-tabler-file-type-xls"
              fill="none"
              height="40"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
              width="40"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0h24v24H0z"
                fill="none"
                stroke="none"
              />
              <path d="M14 3v4a1 1 0 0 0 1 1h4" />
              <path d="M5 12v-7a2 2 0 0 1 2 -2h7l5 5v4" />
              <path d="M4 15l4 6" />
              <path d="M4 21l4 -6" />
              <path
                d="M17 20.25c0 .414 .336 .75 .75 .75h1.25a1 1 0 0 0 1 -1v-1a1 1 0 0 0 -1 -1h-1a1 1 0 0 1 -1 -1v-1a1 1 0 0 1 1 -1h1.25a.75 .75 0 0 1 .75 .75"
              />
              <path d="M11 15v6h3" />
            </svg>
            <svg
              v-if="file.name.split('.').pop() === 'txt'"
              class="icon icon-tabler icons-tabler-outline icon-tabler-file-type-txt"
              fill="none"
              height="40"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
              width="40"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0h24v24H0z"
                fill="none"
                stroke="none"
              />
              <path d="M14 3v4a1 1 0 0 0 1 1h4" />
              <path d="M14 3v4a1 1 0 0 0 1 1h4" />
              <path d="M16.5 15h3" />
              <path d="M5 12v-7a2 2 0 0 1 2 -2h7l5 5v4" />
              <path d="M4.5 15h3" />
              <path d="M6 15v6" />
              <path d="M18 15v6" />
              <path d="M10 15l4 6" />
              <path d="M10 21l4 -6" />
            </svg>
            <svg
              v-if="file.name.split('.').pop() === 'doc' || file.name.split('.').pop() === 'docx'"
              class="icon icon-tabler icons-tabler-outline icon-tabler-file-type-doc"
              fill="none"
              height="40"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
              width="40"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0h24v24H0z"
                fill="none"
                stroke="none"
              />
              <path d="M14 3v4a1 1 0 0 0 1 1h4" />
              <path d="M5 12v-7a2 2 0 0 1 2 -2h7l5 5v4" />
              <path d="M5 15v6h1a2 2 0 0 0 2 -2v-2a2 2 0 0 0 -2 -2h-1z" />
              <path d="M20 16.5a1.5 1.5 0 0 0 -3 0v3a1.5 1.5 0 0 0 3 0" />
              <path d="M12.5 15a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1 -3 0v-3a1.5 1.5 0 0 1 1.5 -1.5z" />
            </svg>
            <svg
              v-if="file.name.split('.').pop() === 'pdf'"
              class="icon icon-tabler icons-tabler-outline icon-tabler-file-type-pdf"
              fill="none"
              height="40"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
              width="40"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0h24v24H0z"
                fill="none"
                stroke="none"
              />
              <path d="M14 3v4a1 1 0 0 0 1 1h4" />
              <path d="M5 12v-7a2 2 0 0 1 2 -2h7l5 5v4" />
              <path d="M5 18h1.5a1.5 1.5 0 0 0 0 -3h-1.5v6" />
              <path d="M17 18h2" />
              <path d="M20 15h-3v6" />
              <path d="M11 15v6h1a2 2 0 0 0 2 -2v-2a2 2 0 0 0 -2 -2h-1z" />
            </svg>
            <svg
              v-if="file.name.split('.').pop() === 'csv'"
              class="icon icon-tabler icons-tabler-outline icon-tabler-file-type-csv"
              fill="none"
              height="40"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
              width="40"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0h24v24H0z"
                fill="none"
                stroke="none"
              />
              <path d="M14 3v4a1 1 0 0 0 1 1h4" />
              <path d="M5 12v-7a2 2 0 0 1 2 -2h7l5 5v4" />
              <path d="M7 16.5a1.5 1.5 0 0 0 -3 0v3a1.5 1.5 0 0 0 3 0" />
              <path
                d="M10 20.25c0 .414 .336 .75 .75 .75h1.25a1 1 0 0 0 1 -1v-1a1 1 0 0 0 -1 -1h-1a1 1 0 0 1 -1 -1v-1a1 1 0 0 1 1 -1h1.25a.75 .75 0 0 1 .75 .75"
              />
              <path d="M16 15l2 6l2 -6" />
            </svg>
            <svg
              v-if="file.name.split('.').pop() === 'mp4' || file.name.split('.').pop() === 'mkv' || file.name.split('.').pop() === 'mpeg-4' || file.name.split('.').pop() === 'webm' || file.name.split('.').pop() === 'mov'"
              class="icon icon-tabler icons-tabler-outline icon-tabler-video"
              fill="none"
              height="40"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              viewBox="0 0 24 24"
              width="40"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0 0h24v24H0z"
                fill="none"
                stroke="none"
              />
              <path d="M15 10l4.553 -2.276a1 1 0 0 1 1.447 .894v6.764a1 1 0 0 1 -1.447 .894l-4.553 -2.276v-4z" />
              <path d="M3 6m0 2a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2z" />
            </svg>
            <div
              v-if="!file.src"
              :class="{'img-details--refused': file.refused}"
              class="img-details"
              :role="file.model ? 'button' : undefined"
              :tabindex="file.model ? 0 : undefined"
              :aria-label="file.model ? `Preview ${file.name}` : undefined"
              @click="handleFilePreviewClick(file)"
              @keydown.enter.prevent="handleFilePreviewClick(file)"
              @keydown.space.prevent="handleFilePreviewClick(file)"
            >
              <v-btn
                class="img-remove"
                :aria-label="`Remove ${file.name}`"
                @click.prevent.stop="removeFile(file)"
              >
                <svg
                  class="icon icon-tabler icons-tabler-outline icon-tabler-x"
                  fill="none"
                  height="20"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2"
                  viewBox="0 0 24 24"
                  width="20"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    d="M0 0h24v24H0z"
                    fill="none"
                    stroke="none"
                  />
                  <path d="M18 6l-12 12" />
                  <path d="M6 6l12 12" />
                </svg>
              </v-btn>
              <h2 v-if="file.model">
                {{ file.name }}
              </h2>
              <span v-if="file.model">{{ formatFileSize(file.size) }}</span>
              <div
                v-if="file.model"
                class="file-actions"
              >
                <AppLightBoxImage
                  v-if="isImageFile(file)"
                  :data-file-id="file.id"
                  :file-id="file.id"
                />
                <AppFileLink
                  v-else
                  v-tooltip:bottom="'View File'"
                  :file-id="file.id"
                  aria-label="Open this file in a new tab"
                  button
                  class="preview-action"
                  color="primary"
                  icon="open_in_new"
                  size="small"
                  variant="text"
                />
              </div>
            </div>
            <div
              v-if="file?.status === 'pending' || file?.status === 'uploading'"
              class="progress-bar-container"
            >
              <v-progress-linear
                :indeterminate="file.indeterminate"
                :model-value="file.progress || 1"
                bg-color="white"
                color="primary"
                height="10"
              />
            </div>
          </div>
        </div>

        <template v-if="!files.length || multiple">
          <v-btn-primary
            class="my-2"
            size="small"
            type="button"
            @click="open"
          >
            Select File
          </v-btn-primary>
          <p class="m-0 description">
            Files must be under {{ maxSize }} MB{{ acceptText ? `. Accepted: ${acceptText}.` : "." }}
          </p>
        </template>
      </div>
      <div
        v-if="disabled"
        class="dropzone__wrapper__disabled"
        @click.prevent
        @drop.prevent
        @dragover.prevent
      />
      <v-messages
        v-if="displayErrorMessages.length > 0"
        :messages="displayErrorMessages"
        active
        class="mt-3"
        color="error"
      />

      <!-- Files previews outside -->
    </div>
  </div>
</template>

<script lang="ts" setup>
import {computed, getCurrentInstance, inject, ref, watchEffect} from "vue"
import {useFileDialog} from "@vueuse/core"
import {$error} from "@/plugins/errorHandler"
import MimeMatcher from 'mime-matcher'
import {VForm} from "vuetify/components"
import AppFileImage from "@modules/Files/resources/ts/components/AppFileImage.vue"
import AppFileLink from "@modules/Files/resources/ts/components/AppFileLink.vue"
import AppLightBoxImage from "@modules/Files/resources/ts/components/AppLightBoxImage.vue"
import {formatFileSize, openFile} from "@modules/Files/resources/ts/file"
import {$http} from "@/plugins/axios"
import useFileUpload from "@modules/Files/resources/ts/composables/useFileUpload"


const form = inject<typeof VForm | null>(Symbol.for('vuetify:form'), null)
if (form) {
  form?.register({
    id: 'app-file-dropzone-' + Math.random().toString(36).substring(7),
    vm: getCurrentInstance(),

    validate: () => {
      if (props.required && !files.value.length) {
        setErrors('This field is required')
        return false
      }
      if (props.rules && props.rules.length) {
        for (const rule of props.rules) {
          if (typeof rule === 'function') {
            const result = rule(files.value)
            if (typeof result === 'string') {
              setErrors(result)
              return false
            }
            if (result instanceof Promise) {
              result.then((result) => {
                if (typeof result === 'string') {
                  setErrors(result)
                  return false
                }
              })
            }
          }
        }
      }
      return true
    },
    reset: () => {
      model.value = props.multiple ? [] : null
      files.value = []
      clearErrors()
    },
    resetValidation: () => {
      clearErrors()
    }
  })
}


type ValidationResult = string | boolean;
type ValidationRule$1 =
  ValidationResult
  | PromiseLike<ValidationResult>
  | ((value: any) => ValidationResult)
  | ((value: any) => PromiseLike<ValidationResult>);


export interface Props {
  required?: boolean,
  label?: string,
  returnObject?: boolean,
  accept?: string[],
  maxSize?: number
  multiple?: boolean
  disabled?: boolean
  errorMessages?: string[]
  rules?: readonly ValidationRule$1[];
  withoutPreview?: boolean
}

const internalErrorMessages = ref<string[]>([])
const displayErrorMessages = computed(() => {
  return [...internalErrorMessages.value, ...props.errorMessages]
})

const isImageFile = (file: DropzoneFile) => {
  return file.type && file.type.includes('image/')
}

// Takes a ROW: it is called from the template, which only ever has rows.
const handleFilePreviewClick = (file: DropzoneFile) => {
  if (!file.model) {
    return
  }
  if (isImageFile(file)) {

    const lightboxes = document.querySelectorAll(`[data-file-id="${file.id}"]`)
    if (lightboxes.length > 0) {
      const lightboxBtn = lightboxes[0].querySelector('i')
      if (lightboxBtn) lightboxBtn.click()
    }
  } else {
    openFile(file.id)
  }
}

const props = withDefaults(defineProps<Props>(), {
  label: undefined,
  maxSize: 20,
  accept: () => ['image/*'],
  maxFiles: 5,
  multiple: false,
  errorMessages: () => [],
  rules: () => [],
  withoutPreview: false,
})

type Arrayable<T> = T | T[]

const model = defineModel<Arrayable<App.Models.File> | Arrayable<number> | null | undefined>()

const {open, onChange} = useFileDialog({
  multiple: props.multiple,
  accept: props.accept.join(', '),
  reset: true,
})

const files = ref<DropzoneFile[]>([])
const active = ref(false)
const dropzoneWrapper = ref(null)


const acceptText = computed(() => {
  const acceptText: string[] = []

  for (const accept of props.accept) {
    if (accept === 'image/*') {
      acceptText.push('images')
    } else if (accept === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      if (!['application/msword'].includes(accept)) {
        acceptText.push('word')
      }
    } else {
      acceptText.push(accept.split('/')[1])
    }
  }
  return acceptText.join(', ')

})

watchEffect(async () => {
  const newfiles: DropzoneFile[] = []
  if (!model.value) {
    files.value = newfiles
    return
  }

  // A fresh const, not a reassigned `let`. Reassigning the narrowed variable
  // widened it straight back to `Arrayable<File> | Arrayable<number>`, which
  // TypeScript then refused to iterate — it cannot know the array branch and
  // the scalar branch line up.
  const modelValues: (App.Models.File | number)[] = Array.isArray(model.value)
    ? model.value
    : [model.value as App.Models.File | number]

  for (const file of modelValues) {
    const foundFile = files.value.find(f => f.id === (typeof file === 'number' ? file : file.id))
    if (foundFile) {
      newfiles.push(foundFile)
      continue
    }
    if (typeof file === 'number') {
      // /files/meta, the JSON route. /files/{id} streams the file itself.
      const {data: {file: fileData, message, errors}, status} = await $http.get(`/files/meta/${file}`).catch(e => e)
      if (status === 404) {
        newfiles.push(refusedRow(file))
        continue
      }
      if ($error(status, message, errors, false)) {
        setErrors(message || 'The attached file could not be loaded.')
        return
      }
      newfiles.push(fromModel(fileData))
    } else {
      newfiles.push(fromModel(file))
    }
  }

  files.value = newfiles
})

// Negative, so a row still uploading is never taken for a stored file: rows are
// matched to files by id.
let lastTemporaryId = 0
const generateFileId = () => --lastTemporaryId

onChange((files) => {
  if (!files?.length) return
  // @ts-ignore
  inputFiles(Array.from(files))
})

/**
 * One row in the dropzone.
 *
 * Deliberately ONE type, not `App.Models.File | FakeFile`. That union was never
 * narrowed at a single read site, and the template reads `.src`, `.status`,
 * `.progress` and `.indeterminate` on every row regardless of where it came
 * from — so each of those was a type error, ~20 of them in this file alone.
 *
 * `model` holds the server record once it exists. That is what `returnObject`
 * hands back to the parent: the row itself carries UI state the API knows
 * nothing about, and a row still uploading has no record to return yet.
 */
type DropzoneFile = {
  id: number
  name: string
  type: string
  size: number
  /** Object URL for a local preview, before the server has the file. */
  src?: string
  progress: number
  indeterminate: boolean
  status: "pending" | "uploading" | "success" | "error"
  message: string | null
  model?: App.Models.File
  /** Attached, but this user may not open it, so there is no record to show. */
  refused?: boolean
}

/** An already-stored file, as a settled row. */
const fromModel = (file: App.Models.File): DropzoneFile => ({
  id: file.id,
  name: file.name,
  type: file.type,
  // The record counts kilobytes; a browser File, and so this row, counts bytes.
  size: file.size * 1000,
  progress: 100,
  indeterminate: false,
  status: "success",
  message: null,
  model: file,
})

/** Holds the place of a file this user may not open, so a save keeps it attached. */
const refusedRow = (id: number): DropzoneFile => ({
  id,
  name: "the attached file",
  type: "",
  size: 0,
  progress: 100,
  indeterminate: false,
  status: "success",
  message: null,
  refused: true,
})

const inputFiles = (inputFiles: File[]) => {
  clearErrors()
  if (!props.multiple && inputFiles.length > 1) {
    setErrors('Only one file is allowed')
    return
  }
  const filesSizesAreValid: boolean = inputFiles.reduce((previousValue, item) => {
    if (!previousValue) return false
    return item.size / 1_000_000 <= props.maxSize
  }, true)

  const filesTypesAreValid: boolean = inputFiles.reduce((previousValue, item) => {
    if (!previousValue) return false
    return props.accept.some(accept => {
      return new MimeMatcher(accept).match(item.type)
    })
  }, true)

  if (!filesSizesAreValid) {
    const largeFiles = inputFiles.filter((item) => item.size / 1_000_000 > props.maxSize)
    const errors: string[] = []
    largeFiles.forEach((file) => {
      errors.push(`File ${file.name} size must be less than ${props.maxSize} MB`)
    })
    setErrors(errors)
    return
  }

  if (!filesTypesAreValid) {
    const wrongTypeFiles = inputFiles.filter((item) => !props.accept.includes(item.type))
    const errors: string[] = []
    wrongTypeFiles.forEach((file) => {
      errors.push(`File ${file.name} is an unsupported file format`)
    })
    setErrors(errors)
    return
  }

  inputFiles.forEach((file) => {
    const fakeFile: DropzoneFile = {
      id: generateFileId(),
      src: URL.createObjectURL(file),
      name: file.name,
      type: file.type,
      size: file.size,
      progress: 0,
      indeterminate: false,
      status: "pending",
      message: null,
    }

    if (props.multiple) {
      files.value.push(fakeFile)
      uploadFileToServer(file, files.value.length - 1)
    } else {
      files.value = [fakeFile]
      uploadFileToServer(file, 0)
    }

  })
}

// Upload file to server
const uploadFileToServer = async (file: File, index: number) => {
  const fileUploader = useFileUpload({
    onProgress: (progressEvent) => {
      files.value[index].progress = progressEvent.progress
      files.value[index].indeterminate = progressEvent.scanning_for_virus
    }
  })

  try {
    const fileData = await fileUploader(file)
    files.value.splice(index, 1, fromModel(fileData))
    handleFileChange()
  } catch (error) {
    files.value.splice(index, 1)
    // `unknown` in a catch under strict mode; narrow before reading .message.
    setErrors(error instanceof Error ? error.message : 'Error uploading file')
  }
}

// Toggles active state for dropping files(styles)
const toggleActive = () => {
  if (!props.disabled) {
    active.value = !active.value
  }
}

// Handles dropped files and input them
const drop = (e: any) => {
  if (props.disabled) {
    return
  }
  toggleActive()
  inputFiles([...e.dataTransfer.files])
}

// Removes file from files list
// Takes a ROW, for the same reason as handleFilePreviewClick above.
const removeFile = async (file: DropzoneFile) => {
  files.value = files.value.filter((item) => item.id !== file.id)
  handleFileChange()
}

// Hover and blur manager
const hover = () => {
  if (!files.value.length) {
    active.value = true
  }
}
const blurDrop = () => {
  active.value = false
}

const handleFileChange = () => {
  // `.model`, not the row. A row is a UI object carrying progress and status;
  // the parent's v-model is typed as the API record. Rows still uploading have
  // no record yet, so they are filtered out rather than emitted half-formed.
  const stored = files.value
    .map((file) => file.model)
    .filter((model): model is App.Models.File => !!model)

  // Ids, unlike records, can include the files this user may not open.
  const ids = files.value.filter((file) => file.model || file.refused).map((file) => file.id)

  if (props.returnObject && props.multiple) {
    model.value = stored
  } else if (props.returnObject) {
    model.value = stored[0]
  } else if (props.multiple) {
    model.value = ids
  } else {
    model.value = ids[0]
  }
}

const setErrors = function (errors: string[] | string) {
  if (!Array.isArray(errors)) {
    errors = [errors]
  }
  internalErrorMessages.value = errors
}

const clearErrors = function () {
  internalErrorMessages.value = []
}
</script>

<style lang="scss" scoped>
* {
  font-family: sans-serif;
}

.m-0 {
  margin: 0;
}

.mt-5 {
  margin-top: 3rem;
}

.dropzone {
  // These are aliases onto the Vuetify theme, not colors of their own. They
  // used to be literal RGB triplets, which meant the indirection LOOKED like
  // theming while a brand palette change left the dropzone untouched — the
  // component was a hardcoded blue island in every project that installed it.
  // Vuetify publishes each theme color as an "R, G, B" triplet, which is the
  // same shape the rgba() calls below already expect.
  --v3-dropzone--primary: var(--v-theme-primary);
  --v3-dropzone--border: var(--v-border-color);
  /* on-surface, not on-surface-variant: the variant is the text color FOR a
     surface-variant background, near white in the light theme, so the hint
     drew at rgb(238,238,238) on white. */
  --v3-dropzone--description: var(--v-theme-on-surface);
  --v3-dropzone--overlay: var(--v-theme-on-surface);
  --v3-dropzone--overlay-opacity: 0.3;
  --v3-dropzone--error: var(--v-theme-error);
  --v3-dropzone--success: var(--v-theme-success);
  position: relative;
  display: flex;
  flex-direction: column;

  // The placeholder artwork uses fill="currentColor" so it tracks the theme
  // rather than staying a fixed grey against a dark surface.
  > svg {
    color: rgba(var(--v3-dropzone--description), var(--v-medium-emphasis-opacity));
  }

  &__wrapper {
    border: 2px dashed rgba(var(--v3-dropzone--border));
    border-radius: 12px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: auto;
    height: 200px;
    transition: 0.3s all ease;
    justify-content: center;

    &--disabled {
      opacity: 0.5;
    }

    &--active {
      border-color: rgba(var(--v-theme-primary)) !important;
      background: rgba(var(--v-theme-primary), 0.1) !important;
    }

    &--error {
      border-color: rgba(var(--v3-dropzone--error)) !important;
    }

    &--success {
      border-color: rgba(var(--v3-dropzone--success)) !important;
    }

    &__disabled {
      position: absolute;
      top: -2px;
      inset-inline-start: -2px;
      width: calc(100% + 4px);
      height: calc(100% + 4px);
      border-radius: 12px;
      background: transparent;
      z-index: 2;
    }

  }
}

.hidden {
  display: none;
}

.select-file {
  background: rgba(var(--v-theme-primary));
  border-radius: 10px;
  font-weight: 600;
  font-size: 12px;
  border: none;
  padding: 10px 20px;
  color: rgb(var(--v-theme-on-primary));
  cursor: pointer;
  margin-bottom: 10px;
  margin-top: 10px;
}

.description {
  font-size: 12px;
  color: rgba(var(--v3-dropzone--description), var(--v-medium-emphasis-opacity));
}

.titles {
  text-align: center;
}

.titles h1 {

  font-size: 20px;
}

.titles h3 {
  margin-top: 30px;

}

// Preview
.preview-container {
  width: 100%;
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  align-items: flex-start;
  justify-content: flex-start;
  flex-wrap: wrap;
  gap: 40px;
}

.preview {
  border-radius: 8px;
  flex-shrink: 0;
  position: relative;
  display: flex;
  align-items: center;
  flex-direction: column;
  justify-content: center;
  overflow: hidden;
  height: 100%;
  width: 100%;

  // Never seen: the whole row is the button. Out of the flow, or the space it
  // held cut off the file name.
  .file-actions {
    position: absolute;
    visibility: hidden;
  }

  .v-img {
    width: 100%;
    height: 100%;
  }

  &:hover {
    .img-details {
      opacity: 1 !important;
      visibility: visible !important;
    }
  }

  .img-details {
    opacity: 0;
    visibility: hidden;
    position: absolute;
    top: 0;
    inset-inline-start: 0;
    width: 100%;
    height: 100%;
    background: rgba(
        var(--v3-dropzone--overlay),
        var(--v3-dropzone--overlay-opacity)
    );
    border-radius: 8px;
    transition: all 0.2s linear;
    -webkit-backdrop-filter: blur(7px);
    backdrop-filter: blur(7px);
    filter: grayscale(1%);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    cursor: pointer;

    // The row is a message, so the overlay adds the remove button and no blur.
    &--refused {
      background: none;
      -webkit-backdrop-filter: none;
      backdrop-filter: none;
      cursor: default;
    }

    h2 {
      font-size: 14px;

      text-align: center;
      // Sits on the dark image overlay, so it wants the SURFACE color
      // (light in a light theme) rather than its inverse.
      color: rgb(var(--v-theme-surface));
      max-width: 40%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;

      @media (max-width: 400px) {
        max-width: 200px;
      }
    }

    span {
      font-size: 12px;
      font-weight: 600;
      text-align: center;
      color: rgb(var(--v-theme-surface));
    }

    .img-remove {
      background: rgba(var(--v3-dropzone--error));
      border-radius: 10px;
      border: none;
      padding: 5px;
      color: rgb(var(--v-theme-on-error));
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      position: absolute;
      top: 10px;
      right: 10px;
      transition: all 0.2s linear;

      &:active {
        transform: scale(0.9);
      }

      &:hover {
        background: rgba(var(--v3-dropzone--error), 0.8);
      }
    }
  }

  &__file {
    border: 1px dashed rgba(var(--v3-dropzone--primary));

    &--error {
      border-color: rgba(var(--v3-dropzone--error)) !important;
    }
  }
}

.progress-bar-container {
  position: absolute;
  bottom: 0;
  // The track behind the bar, not a color in its own right.
  background-color: rgba(var(--v-theme-on-surface), 0.2);
  border-radius: 5px;
  overflow: hidden;
  width: 100%;
  height: 10px;

  .progress-bar {
    height: 100%;
    background-color: rgba(var(--v3-dropzone--primary));
    text-align: center;
    font-size: 10px;
    line-height: 10px;
    color: rgb(var(--v-theme-on-primary));
    width: 0;
    transition: width 0.5s ease-in-out;
  }
}


</style>
