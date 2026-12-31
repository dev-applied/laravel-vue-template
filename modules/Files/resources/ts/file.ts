import {$http} from "@/plugins/axios"
import {getAuthToken} from "@/plugins/authToken"
import {$error} from "@/plugins/errorHandler"

/**
 * Links to files, for <img src> and <a href>.
 *
 * Those cannot send an Authorization header, so the server signs a link that
 * works on its own and stops working after `files.link_minutes`. A template
 * wants AppFileImage or AppFileLink (or useFileLink under both), which also
 * replace a link that ran out.
 */
type FileLink = {url: string, renewAt: number}

let links = new Map<string, FileLink>()
let requests = new Map<string, Promise<string>>()
let issuedTo: string | null = null

/** A link opens the file for whoever holds it, so a new sign-in starts empty. */
function forgetOtherUsers(): void {
  const token = getAuthToken()
  if (token !== issuedTo) {
    links = new Map()
    requests = new Map()
    issuedTo = token
  }
}

/** The link already issued for this file and size, unless it is about to run out. */
export function readyFileLink(id: number, size: string = "thumbnail"): string | undefined {
  forgetOtherUsers()
  const link = links.get(`${id}:${size}`)

  return link && Date.now() < link.renewAt ? link.url : undefined
}

/**
 * A working link to a file. Rejects with the response when the server refuses.
 *
 * @param refused  a link that just failed to load, so it is not handed out again
 */
export function fileLink(id: number, size: string = "thumbnail", refused?: string): Promise<string> {
  const ready = readyFileLink(id, size)
  if (ready && ready !== refused) {
    return Promise.resolve(ready)
  }

  const key = `${id}:${size}`
  const running = requests.get(key)
  if (running) {
    return running
  }

  // Held here because a sign-in while this is in flight replaces both maps, and
  // the answer belongs to the user who asked.
  const [ownLinks, ownRequests] = [links, requests]
  const askedAt = Date.now()
  const request = $http.get<{url: string, expires_in: number}>(`/files/link/${id}/${size}`)
    .then(({data}) => {
      // Replaced in the last tenth of its life, so it cannot run out in use.
      ownLinks.set(key, {url: data.url, renewAt: askedAt + data.expires_in * 900})

      return data.url
    })
    .finally(() => ownRequests.delete(key))
  ownRequests.set(key, request)

  return request
}

/**
 * Open a picture in a new tab; the server sends anything else to be saved. Call
 * it from a click, or the browser blocks the tab.
 */
export async function openFile(id: number, size: string = "original"): Promise<void> {
  try {
    const url = readyFileLink(id, size) ?? await fileLink(id, size)
    // Opened last. A tab opened before the request stays behind, empty, when
    // the file arrives as a download.
    const tab = window.open(url, "_blank")
    if (tab) {
      tab.opener = null
    } else {
      // Safari blocks a tab that opens after a request. The link is ready now,
      // so the next click opens it at once.
      $error(500, "Your browser blocked the new tab. Click again to open the file.")
    }
  } catch (e: any) {
    $error(e.status ?? 500, e.data?.message || "The file could not be opened.", e.data?.errors)
  }
}

/** Save a file. An XHR can send the Authorization header, so it needs no link. */
export function downloadFile(id: number, size: string = "original"): Promise<any> {
  return $http.download(`/files/download/${id}/${size}`)
}

/**
 * How every size in this module reads, from a size in bytes. 1 KB is 1,000
 * bytes and only whole ones count, because that is what the server stores: a
 * file reads the same before and after it is uploaded. File::size_formatted is
 * the same rule in PHP.
 */
export function formatFileSize(bytes: number): string {
  const kilobytes = Math.floor(bytes / 1000)
  if (kilobytes < 1) {
    return "Less than 1 KB"
  }
  if (kilobytes < 1000) {
    return `${kilobytes} KB`
  }

  return kilobytes < 1_000_000
    ? `${Math.round(kilobytes / 10) / 100} MB`
    : `${Math.round(kilobytes / 10_000) / 100} GB`
}

export default {link: fileLink, open: openFile, download: downloadFile, formatFileSize}
