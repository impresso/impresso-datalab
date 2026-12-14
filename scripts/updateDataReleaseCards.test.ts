import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { spawnSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { getEnvVariables, getResourceWithBearerToken, projectRoot } from "./utils"
import { updateDataReleaseCards } from "./updateDataReleaseCards"

vi.mock("node:fs", () => ({ writeFileSync: vi.fn() }))
vi.mock("./utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./utils")>()),
  getEnvVariables: vi.fn(),
  getResourceWithBearerToken: vi.fn(),
}))

describe("updateDataReleaseCards", () => {
  const token = "abcd-secret-token-wxyz"

  beforeEach(() => {
    vi.resetAllMocks()
    vi.stubEnv("GITHUB_ACTIONS", "")
    vi.spyOn(console, "info").mockImplementation(() => {})
    vi.spyOn(console, "warn").mockImplementation(() => {})
    vi.spyOn(console, "error").mockImplementation(() => {})
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it("reports masked credentials and saves transformed cards", async () => {
    vi.mocked(getEnvVariables).mockReturnValue({
      DATA_RELEASE_CARD_URLS:
        "https://example.com/refs/tags/v1/releases/card.json, https://example.com/invalid",
      GITHUB_TOKEN: token,
    })
    vi.mocked(getResourceWithBearerToken).mockResolvedValue({
      impresso_corpus_overview: { media_stats: { titles: 12 } },
    })

    const success = await updateDataReleaseCards()

    expect(success).toBe(false)
    expect(getResourceWithBearerToken).toHaveBeenCalledWith(
      "https://example.com/refs/tags/v1/releases/card.json",
      token,
      expect.stringContaining("dataReleaseCard-v1-card.json.log.json"),
      { quiet: true },
    )
    expect(writeFileSync).toHaveBeenCalledWith(
      expect.stringContaining("v1-card.json"),
      expect.stringContaining('"npsStats"'),
      "utf-8",
    )
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("****"))
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain("abcd")
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain("wxyz")
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("Skipped 1"))
  })

  it("reports HTTP errors without dumping request credentials and continues", async () => {
    vi.mocked(getEnvVariables).mockReturnValue({
      DATA_RELEASE_CARD_URLS:
        "https://example.com/a.json,https://example.com/b.json",
      GITHUB_TOKEN: token,
    })
    vi.mocked(getResourceWithBearerToken)
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 401 },
        config: { headers: { Authorization: `token ${token}` } },
      })
      .mockResolvedValueOnce({})

    const success = await updateDataReleaseCards()

    expect(success).toBe(false)
    expect(console.error).toHaveBeenCalledWith("  Failed: HTTP 401")
    expect(getResourceWithBearerToken).toHaveBeenCalledTimes(2)
    expect(console.info).toHaveBeenCalledWith(
      expect.stringContaining("1 succeeded, 1 failed, 0 skipped"),
    )
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(token)
  })

  it("shows token fragments only when requested", async () => {
    vi.mocked(getEnvVariables).mockReturnValue({
      DATA_RELEASE_CARD_URLS: "https://example.com/a.json",
      GITHUB_TOKEN: token,
    })
    vi.mocked(getResourceWithBearerToken).mockResolvedValue({})

    await updateDataReleaseCards({ showTokenFragments: true })

    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("abcd...wxyz"))
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain(token)
  })

  it("accepts the token-fragment flag on the command line", () => {
    const run = (args: string[]) =>
      spawnSync(
        process.execPath,
        [
          resolve(projectRoot, "node_modules/tsx/dist/cli.mjs"),
          resolve(projectRoot, "scripts/updateDataReleaseCards.ts"),
          ...args,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            GITHUB_ACTIONS: "true",
            GITHUB_TOKEN: token,
            DATA_RELEASE_CARD_URLS: "invalid",
            NO_COLOR: "1",
          },
        },
      )

    const defaultRun = run([])
    const explicitRun = run(["--show-token-fragments"])

    expect(defaultRun.status).toBe(1)
    expect(defaultRun.stdout).toContain("GitHub token: ****")
    expect(defaultRun.stdout).not.toContain("abcd")
    expect(defaultRun.stdout).not.toContain("wxyz")
    expect(explicitRun.status).toBe(1)
    expect(explicitRun.stdout).toContain("GitHub token: abcd...wxyz")
    expect(explicitRun.stdout).not.toContain(token)
  }, 30000)

  it("fully masks short tokens even when fragments are requested and redacts errors", async () => {
    vi.mocked(getEnvVariables).mockReturnValue({
      DATA_RELEASE_CARD_URLS: "https://example.com/a.json",
      GITHUB_TOKEN: "short",
    })
    vi.mocked(getResourceWithBearerToken).mockRejectedValue(
      new Error("Unable to use short"),
    )

    await updateDataReleaseCards({ showTokenFragments: true })

    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("****"))
    expect(console.error).toHaveBeenCalledWith("  Failed: Unable to use [redacted]")
  })

  it("reports the file that supplied the token", async () => {
    vi.mocked(getEnvVariables).mockImplementationOnce(function () {
      const options: { onSource: (key: string, source: string) => void } =
        arguments[2]
      options.onSource("GITHUB_TOKEN", `${projectRoot}/.env.local`)
      return {
        DATA_RELEASE_CARD_URLS: "https://example.com/card.json",
        GITHUB_TOKEN: token,
      }
    })
    vi.mocked(getResourceWithBearerToken).mockResolvedValue({})

    await updateDataReleaseCards()

    expect(console.info).toHaveBeenCalledWith(
      expect.stringContaining("(.env.local)"),
    )
  })

  it("fully masks the token and disables redirects and dotenv in GitHub Actions", async () => {
    vi.stubEnv("GITHUB_ACTIONS", "true")
    vi.mocked(getEnvVariables).mockReturnValue({
      DATA_RELEASE_CARD_URLS: "https://raw.githubusercontent.com/o/r/main/card.json",
      GITHUB_TOKEN: token,
    })
    vi.mocked(getResourceWithBearerToken).mockResolvedValue({})

    expect(await updateDataReleaseCards()).toBe(true)

    expect(getEnvVariables).toHaveBeenCalledWith(
      ["DATA_RELEASE_CARD_URLS", "GITHUB_TOKEN"],
      false,
      { loadDotenv: false, onSource: expect.any(Function) },
    )
    expect(getResourceWithBearerToken).toHaveBeenCalledWith(
      expect.any(String),
      token,
      expect.any(String),
      { quiet: true, maxRedirects: 0 },
    )
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining("****"))
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain("abcd")
    expect(JSON.stringify(vi.mocked(console.info).mock.calls)).not.toContain("wxyz")
  })

  it("prints errors in bold red on a terminal", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(process.stdout, "isTTY")
    Object.defineProperty(process.stdout, "isTTY", { value: true, configurable: true })
    vi.stubEnv("NO_COLOR", "")
    vi.resetModules()
    try {
      vi.mocked(getEnvVariables).mockReturnValue({
        DATA_RELEASE_CARD_URLS: "https://example.com/card.json",
        GITHUB_TOKEN: token,
      })
      vi.mocked(getResourceWithBearerToken).mockRejectedValue(new Error("broken"))
      const { updateDataReleaseCards: update } = await import(
        "./updateDataReleaseCards"
      )

      await update()

      expect(console.error).toHaveBeenCalledWith("\x1b[1;31m  Failed: broken\x1b[0m")
    } finally {
      if (descriptor) Object.defineProperty(process.stdout, "isTTY", descriptor)
      else Reflect.deleteProperty(process.stdout, "isTTY")
    }
  })
})
