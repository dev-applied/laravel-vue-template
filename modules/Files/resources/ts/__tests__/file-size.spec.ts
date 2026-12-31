import {describe, expect, it, vi} from "vitest"

vi.mock("@/plugins/axios", () => ({$http: {}}))
vi.mock("@/plugins/authToken", () => ({getAuthToken: () => null}))
vi.mock("@/plugins/errorHandler", () => ({$error: vi.fn()}))

import {formatFileSize} from "@modules/Files/resources/ts/file"

describe("formatFileSize", () => {
  // File::size_formatted has the same cases in FileUploadTest.php.
  it.each([
    [0, "Less than 1 KB"],
    [1, "1 KB"],
    [14, "14 KB"],
    [999, "999 KB"],
    [1000, "1 MB"],
    [2048, "2.05 MB"],
    [2675, "2.68 MB"],
    [1_500_000, "1.5 GB"],
  ])("reads %i thousand bytes the way the server does", (kilobytes, expected) => {
    expect(formatFileSize(kilobytes * 1000)).toBe(expected)
  })

  it("reads a file on this computer the same before and after it is stored", () => {
    // The server keeps whole thousands: 14,325 bytes is stored as 14.
    expect(formatFileSize(14_325)).toBe("14 KB")
    expect(formatFileSize(1_270)).toBe("1 KB")
    expect(formatFileSize(999)).toBe("Less than 1 KB")
  })
})
