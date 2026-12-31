import {type MaybeRefOrGetter, ref, toValue, watch} from "vue"
import {fileLink} from "@modules/Files/resources/ts/file"

/**
 * A signed link to a file as a ref: undefined until the server has issued it.
 *
 * AppFileImage and AppFileLink cover a picture and a link. Use this directly
 * only for a picture shown some other way, such as a CSS background, and call
 * `load()` again before relying on a link that may have run out. It does not
 * suit <video> or an iframe: the server sends no byte ranges, which Safari needs
 * to play a video, and sends everything but a picture to be saved.
 */
export default function useFileLink(
  id: MaybeRefOrGetter<number | null | undefined>,
  size: MaybeRefOrGetter<string> = "thumbnail"
) {
  const url = ref<string>()
  const failed = ref(false)
  /** The server said no. Unlike a server that is down, asking again will not help. */
  const denied = ref(false)
  let latest = 0

  /** @param refused  a link that just failed to load, so a new one is issued */
  async function load(refused?: string): Promise<void> {
    const turn = ++latest
    const fileId = toValue(id)
    if (!fileId) {
      return
    }

    try {
      const link = await fileLink(fileId, toValue(size), refused)
      if (turn === latest) {
        url.value = link
        failed.value = false
        denied.value = false
      }
    } catch (e: any) {
      // Not a toast: a list of refused pictures would raise one each. The
      // component shows the failure where the picture or link would have been.
      if (turn === latest) {
        failed.value = true
        denied.value = e?.status === 404
      }
    }
  }

  watch([() => toValue(id), () => toValue(size)], () => {
    url.value = undefined
    failed.value = false
    denied.value = false
    load()
  }, {immediate: true})

  return {url, failed, denied, load}
}
