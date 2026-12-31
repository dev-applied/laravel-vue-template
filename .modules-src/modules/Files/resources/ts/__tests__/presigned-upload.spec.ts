// @vitest-environment jsdom
import {createServer, type IncomingHttpHeaders, type Server} from "node:http"
import type {AddressInfo} from "node:net"
import {afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi} from "vitest"

// The real axios and the app's real $http, against a real server, so this reads
// the headers that were sent and not the ones the code meant to send. Only what
// axios.ts needs from the rest of the app is replaced.
vi.mock("@/plugins/authToken", () => ({getAuthToken: () => "api-token"}))
vi.mock("@/router", () => ({default: {}}))
vi.mock("@/stores/user", () => ({useUserStore: vi.fn()}))
vi.mock("heic-to", () => ({heicTo: vi.fn(), isHeic: async () => false}))

import {$http} from "@/plugins/axios"
import useFileUpload from "@modules/Files/resources/ts/composables/useFileUpload"

type Received = {method: string, path: string, headers: IncomingHttpHeaders, body: string}

const photo = new File(["photo bytes"], "a.jpg", {type: "image/jpeg"})
let server: Server
let origin: string
let received: Received[]
/** What the bucket answers, or null to hang up on the browser. */
let bucketStatus: number | null

/** The app under /api and the bucket under /bucket, both on another origin than the page. */
beforeAll(async () => {
  server = createServer((request, response) => {
    let body = ""
    request.on("data", (chunk) => body += chunk)
    request.on("end", () => {
      response.setHeader("Access-Control-Allow-Origin", request.headers.origin ?? "*")
      response.setHeader("Access-Control-Allow-Credentials", "true")
      response.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT")
      response.setHeader("Access-Control-Allow-Headers", request.headers["access-control-request-headers"] ?? "")
      if (request.method === "OPTIONS") {
        response.end()
        return
      }

      const path = request.url!
      received.push({method: request.method!, path, headers: request.headers, body})
      if (path.startsWith("/bucket")) {
        if (bucketStatus === null) {
          request.socket.destroy()
          return
        }
        // S3 answers in XML, so there is nothing in the body to show anybody.
        response.writeHead(bucketStatus).end(bucketStatus === 200 ? "" : "<Error/>")
        return
      }
      response.setHeader("Content-Type", "application/json")
      response.end(JSON.stringify(path === "/api/files/generate-presigned-url"
        ? {fileId: 7, url: `${origin}/bucket/a.jpg?X-Amz-Signature=abc`}
        : {file: {id: 7, processed: true}}))
    })
  })
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})

afterAll(() => {
  server.closeAllConnections()
  server.close()
})

beforeEach(() => {
  received = []
  bucketStatus = 200
  $http.defaults.baseURL = `${origin}/api`
  vi.stubEnv("VITE_FILESYSTEM_DISK", "s3")
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe("useFileUpload on s3-presigned", () => {
  it("sends the bucket the bytes and never the API token", async () => {
    await expect(useFileUpload()(photo)).resolves.toMatchObject({id: 7})

    const [toBucket, ...others] = received.filter(({path}) => path.startsWith("/bucket"))
    expect(others).toHaveLength(0)
    expect(toBucket).toMatchObject({method: "PUT", path: "/bucket/a.jpg?X-Amz-Signature=abc", body: "photo bytes"})
    expect(toBucket.headers["content-type"]).toBe("image/jpeg")
    expect(toBucket.headers).not.toHaveProperty("authorization")
    expect(JSON.stringify(toBucket)).not.toContain("api-token")

    // The app's own requests do carry it, so this test can see the header.
    const toApp = received.filter(({path}) => path.startsWith("/api"))
    expect(toApp.map(({method, path}) => `${method} ${path}`)).toEqual([
      "POST /api/files/generate-presigned-url",
      "PUT /api/files/process/7",
      "GET /api/files/meta/7",
    ])
    toApp.forEach(({headers}) => expect(headers.authorization).toBe("bearer api-token"))
  })

  it.each([
    ["refuses", 403],
    ["cannot be reached", null],
  ])("stops with a message when the bucket %s", async (_, status) => {
    bucketStatus = status
    await expect(useFileUpload()(photo)).rejects.toThrow("Error uploading file")
    expect(received.map(({path}) => path)).not.toContain("/api/files/process/7")
  })
})
