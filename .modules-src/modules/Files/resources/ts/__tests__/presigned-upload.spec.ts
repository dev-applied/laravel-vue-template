// @vitest-environment jsdom
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"

// vi.hoisted, because vi.mock runs before any other line of this file.
const http = vi.hoisted(() => ({get: vi.fn(), post: vi.fn(), put: vi.fn()}))
const bucket = vi.hoisted(() => ({put: vi.fn()}))
vi.mock("@/composables/useHttp", () => ({
  default: () => ({$http: http, $error: (status: number) => status > 204}),
}))
vi.mock("axios", () => ({default: bucket}))
vi.mock("heic-to", () => ({heicTo: vi.fn(), isHeic: async () => false}))

import useFileUpload from "@modules/Files/resources/ts/composables/useFileUpload"

const BUCKET_URL = "https://client-files.s3.amazonaws.com/uploads/a.jpg?X-Amz-Signature=abc"
const photo = new File(["bytes"], "a.jpg", {type: "image/jpeg"})

beforeEach(() => {
  vi.stubEnv("VITE_FILESYSTEM_DISK", "s3")
  http.post.mockReset().mockResolvedValue({status: 200, data: {fileId: 7, url: BUCKET_URL}})
  http.put.mockReset().mockResolvedValue({status: 200, data: {}})
  http.get.mockReset().mockResolvedValue({status: 200, data: {file: {id: 7, processed: true}}})
  bucket.put.mockReset().mockResolvedValue({status: 200})
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("useFileUpload on s3-presigned", () => {
  it("sends the bytes to the bucket without the app's client, which adds the API token", async () => {
    await expect(useFileUpload()(photo)).resolves.toMatchObject({id: 7})

    expect(bucket.put).toHaveBeenCalledWith(BUCKET_URL, photo, expect.objectContaining({
      headers: {"Content-Type": "image/jpeg"},
    }))
    expect(http.put.mock.calls.map(([url]) => url)).toEqual(["/files/process/7"])
  })

  it("stops with a message when the bucket refuses, or cannot be reached", async () => {
    // S3 answers in XML, so there is nothing in the body to show anybody.
    bucket.put.mockRejectedValueOnce({response: {status: 403, data: "<Error/>"}})
    await expect(useFileUpload()(photo)).rejects.toThrow("Error uploading file")

    bucket.put.mockRejectedValueOnce(new Error("Network Error"))
    await expect(useFileUpload()(photo)).rejects.toThrow("Error uploading file")

    expect(http.put).not.toHaveBeenCalled()
  })
})
