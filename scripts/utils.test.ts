import { afterEach, describe, expect, it, vi } from "vitest"
import dotenv from "dotenv"
import { resolve } from "node:path"
import { getEnvVariables, projectRoot } from "./utils"

describe("getEnvVariables", () => {
  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllEnvs()
  })

  it("gives environment variables precedence over dotenv files", () => {
    vi.stubEnv("NODE_ENV", "test")
    vi.stubEnv("GITHUB_TOKEN", "from-environment")
    const onSource = vi.fn()
    vi.spyOn(dotenv, "config").mockImplementation((options) => {
      const parsed = { GITHUB_TOKEN: "from-file" }
      Object.assign(options?.processEnv ?? {}, parsed)
      return { parsed }
    })

    const vars = getEnvVariables(["GITHUB_TOKEN"], false, {
      onSource,
    })

    expect(vars.GITHUB_TOKEN).toBe("from-environment")
    expect(onSource).toHaveBeenCalledOnce()
    expect(onSource).toHaveBeenCalledWith("GITHUB_TOKEN", "environment")
  })

  it("uses and reports the last dotenv file when the environment is unset", () => {
    vi.stubEnv("NODE_ENV", "test")
    vi.stubEnv("GITHUB_TOKEN", undefined)
    const onSource = vi.fn()
    vi.spyOn(dotenv, "config").mockImplementation((options) => {
      const path = String(options?.path)
      const parsed: Record<string, string> = path.endsWith(".env.test.local")
        ? { GITHUB_TOKEN: "from-test-local" }
        : { GITHUB_TOKEN: "from-other-file" }
      Object.assign(options?.processEnv ?? {}, parsed)
      return { parsed }
    })

    const vars = getEnvVariables(["GITHUB_TOKEN"], false, { onSource })

    expect(vars.GITHUB_TOKEN).toBe("from-test-local")
    expect(onSource).toHaveBeenCalledOnce()
    expect(onSource).toHaveBeenCalledWith(
      "GITHUB_TOKEN",
      resolve(projectRoot, ".env.test.local"),
    )
  })

  it("preserves environment precedence without source reporting", () => {
    vi.stubEnv("GITHUB_TOKEN", "from-environment")
    vi.spyOn(dotenv, "config").mockImplementation((options) => {
      const parsed = { GITHUB_TOKEN: "from-file" }
      Object.assign(options?.processEnv ?? {}, parsed)
      return { parsed }
    })

    expect(getEnvVariables(["GITHUB_TOKEN"]).GITHUB_TOKEN).toBe(
      "from-environment",
    )
  })

  it.each([
    { available: [".env", ".env.development", ".env.local", ".env.development.local"], expected: ".env.development.local" },
    { available: [".env", ".env.development", ".env.local"], expected: ".env.local" },
    { available: [".env", ".env.development"], expected: ".env.development" },
    { available: [".env"], expected: ".env" },
  ])("uses the last available file in a custom precedence order", ({ available, expected }) => {
    vi.stubEnv("GITHUB_TOKEN", undefined)
    const onSource = vi.fn()
    const envFiles = [".env", ".env.development", ".env.local", ".env.development.local"]
    vi.spyOn(dotenv, "config").mockImplementation((options) => {
      const file = String(options?.path).slice(projectRoot.length + 1)
      if (!available.includes(file)) return { parsed: undefined }
      const parsed = { GITHUB_TOKEN: `value-from-${file}` }
      Object.assign(options?.processEnv ?? {}, parsed)
      return { parsed }
    })

    const vars = getEnvVariables(["GITHUB_TOKEN"], true, { envFiles, onSource })

    expect(vars.GITHUB_TOKEN).toBe(`value-from-${expected}`)
    expect(onSource).toHaveBeenCalledWith(
      "GITHUB_TOKEN",
      resolve(projectRoot, expected),
    )
  })

  it("reports the environment without loading dotenv when disabled", () => {
    vi.stubEnv("GITHUB_TOKEN", "from-environment")
    const config = vi.spyOn(dotenv, "config")
    const onSource = vi.fn()

    const vars = getEnvVariables(["GITHUB_TOKEN"], false, {
      loadDotenv: false,
      onSource,
    })

    expect(vars.GITHUB_TOKEN).toBe("from-environment")
    expect(onSource).toHaveBeenCalledWith("GITHUB_TOKEN", "environment")
    expect(config).not.toHaveBeenCalled()
  })
})
