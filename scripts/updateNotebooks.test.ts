import { writeFileSync } from "node:fs"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { getIpynbContentsFromUrl } from "../utils/githubApi.js"
import { parseNotebookArgs, updateNotebooks } from "./updateNotebooks"

vi.mock("node:fs", () => ({
  readdirSync: vi.fn(() => ["example.mdx"]),
  readFileSync: vi.fn(
    () => "---\ngithubUrl: https://github.com/o/r/blob/main/example.ipynb\nsha: same\n---\n",
  ),
  writeFileSync: vi.fn(),
}))
vi.mock("../utils/githubApi.js", () => ({
  getLatestCommitFromUrl: vi.fn(async () => ({
    sha: "same",
    commit: { author: { date: "2026-01-01" } },
  })),
  getIpynbContentsFromUrl: vi.fn(async () => ({
    cells: [{ cell_type: "markdown", source: ["# Title"] }],
  })),
}))
vi.mock("../utils/ipynb.js", () => ({
  getTitleFromIpynb: vi.fn(() => ({ title: "Title", cellIdx: 0 })),
  extractMdFromIpynbCells: vi.fn(() => ({ content: "Body", links: [] })),
}))
vi.mock("./utils", () => ({
  projectRoot: "/project",
  getEnvVariables: vi.fn(() => ({ GITHUB_TOKEN: undefined })),
}))

describe("notebook update arguments", () => {
  it("accepts force and a filename in either order", () => {
    expect(parseNotebookArgs(["--force", "example.mdx"])).toEqual({
      notebookToUpdate: "example.mdx",
      force: true,
      help: false,
    })
    expect(parseNotebookArgs(["example.mdx", "-f"]).force).toBe(true)
    expect(parseNotebookArgs(["--help"]).help).toBe(true)
    expect(parseNotebookArgs(["-h"]).help).toBe(true)
  })

  it("rejects unknown options and multiple filenames", () => {
    expect(() => parseNotebookArgs(["--unknown"])).toThrow()
    expect(() => parseNotebookArgs(["one.mdx", "two.mdx"])).toThrow(
      "Provide at most one notebook filename",
    )
  })
})

describe("forced notebook updates", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv("FORCE_UPDATE", undefined)
    vi.spyOn(console, "info").mockImplementation(() => {})
    vi.spyOn(console, "warn").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it("skips unchanged notebooks without force", async () => {
    await updateNotebooks("example.mdx")

    expect(getIpynbContentsFromUrl).not.toHaveBeenCalled()
    expect(writeFileSync).not.toHaveBeenCalled()
  })

  it.each(["argument", "environment"])(
    "updates an unchanged notebook when forced by %s",
    async (source) => {
      if (source === "environment") vi.stubEnv("FORCE_UPDATE", "1")

      await updateNotebooks("example.mdx", source === "argument")

      expect(getIpynbContentsFromUrl).toHaveBeenCalledOnce()
      expect(writeFileSync).toHaveBeenCalledOnce()
    },
  )
})
