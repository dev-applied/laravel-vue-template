<template>
  <div class="mb-3">
    <v-row no-gutters>
      <div class="font-weight-bold mb-2 text-medium-emphasis">
        {{ props.label }}
      </div>
    </v-row>
    <v-btn
      :loading="loading"
      class="text-capitalize mb-2"
      color="primary"
      v-bind="props.btnAttributes"
      @click="open"
    >
      <span v-if="!internalFile || !internalFile.name">Upload {{ props.buttonTitle }}</span>
      <span v-else>Change {{ props.buttonTitle }}</span>
    </v-btn>
    <span
      v-if="props.extraInfo"
      class="ml-3 align-center mt-2 text-medium-emphasis"
    >
      {{ props.extraInfo }}
    </span>
    <v-messages
      :active="errorMessages.length > 0"
      :messages="errorMessages"
      class="mx-auto mb-1"
      color="error"
    />
    <div
      v-if="internalFile && internalFile.name"
      class="align-center font-weight-bold d-flex mb-6"
    >
      <app-file-image
        v-if="fileId && isImage"
        :file-id="fileId"
        :rounded="props.previewCircle ? 'circle' : undefined"
        :style="`max-width: ${props.width}px;`"
        :width="props.width"
        class="mr-4"
      />
      <app-file-link
        v-if="!isImage"
        :file-id="internalFile.id"
        class="text-primary text-decoration-none"
        title="View File"
      >
        File: {{ internalFile.name }} ({{ size(internalFile) }})
      </app-file-link>
      <span v-else>
        File: {{ internalFile.name }}
      </span>

      <v-btn
        :title="`Remove ${props.buttonTitle}`"
        class="ml-3"
        variant="text"
        @click="removeFile"
      >
        <v-icon
          color="red"
          size="24"
        >
          close
        </v-icon>
      </v-btn>
    </div>
  </div>
</template>

<script lang='ts' setup>
import {useFileDialog} from "@vueuse/core"
import useHttp from "@/composables/useHttp"
import AppFileImage from "@modules/Files/resources/ts/components/AppFileImage.vue"
import AppFileLink from "@modules/Files/resources/ts/components/AppFileLink.vue"
import {computed, type PropType, ref, watch} from "vue"

const fileId = defineModel<number | undefined | null>()
const internalFile = ref<App.Models.File | undefined>()
const loading = ref(false)
const {$http, $error} = useHttp()
const props = defineProps({
  modelValue: {
    type: [Number, String],
    default: undefined
  },
  label: {
    type: String,
    default: 'File Upload'
  },
  buttonTitle: {
    type: String,
    default: 'Image'
  },
  extraInfo: {
    type: String,
    default: '(Select an image less than 10mb)'
  },
  accept: {
    type: String,
    default: 'image/png, image/jpeg, image/jpg'
  },
  width: {
    type: Number,
    default: 60
  },
  height: {
    type: Number,
    default: 60
  },
  maxSize: {
    type: Number,
    default: 10242880
  },
  btnAttributes: {
    type: Object,
    default: () => ({})
  },
  errorMessages: {
    type: Array as PropType<string[]>,
    default: () => []
  },
  previewCircle: {
    type: Boolean,
    default: false
  }
})
const internalErrorMessages = ref<string[]>([])
const isImage = computed(() => {
  return props.accept.includes('image')
})

const {open, onChange} = useFileDialog({
  multiple: false,
  accept: props.accept,
  reset: true
})

const removeFile = () => {
  internalFile.value = undefined
  fileId.value = null
}

const getFile = async (id: number) => {
  // /files/meta, the JSON route. /files/view returns the file's bytes or a
  // redirect to them, so `data.file` was always undefined here.
  const {data: {file, message, errors}, status} = await $http.get(`/files/meta/${id}`).catch(e => e)
  if ($error(status, message, errors)) {
    return
  }
  internalFile.value = file
}

const size = (file: App.Models.File) => {
  const size = file.size || 0
  if (size < 1000) {
    return `${Math.floor(size)} kb`
  } else {
    return `${Math.floor(size / 1000)} mb`
  }
}

watch(() => props.errorMessages, (messages: string[]) => {
  internalErrorMessages.value = messages
})

onChange(async (files) => {
  if (!files?.length) return
  const submittedFile = files[0]

  const formData = new FormData()
  internalErrorMessages.value = []
  if (submittedFile.size > props.maxSize) {
    const size = Math.floor(props.maxSize / 1000000)
    internalErrorMessages.value.push(`File size must be less than ${size}mb`)
    return
  }

  formData.append('file', submittedFile)


  loading.value = true
  const {data: {file, message, errors}, status} = await $http.post<{
    file: App.Models.File
  // POST /files is the upload route (Routes/api.php, and what useFileUpload
  // uses). '/files/upload' has no route, so every upload here failed.
  }>('/files', formData, {
    headers: {
      'Content-Type': 'multipart/form-data'
    }
  }).catch(e => e)
  loading.value = false
  if ($error(status, message, errors)) {
    internalErrorMessages.value.push(message)
    return
  }
  internalFile.value = file


  fileId.value = file.id
})

watch(fileId, (id: number | undefined | null) => {
  if (id) {
    getFile(id)
  } else {
    internalFile.value = undefined
  }
}, {immediate: true})

</script>

<style lang='scss' scoped>
</style>
