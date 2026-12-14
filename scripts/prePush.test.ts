import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { spawnSync } from "node:child_process"
import { describe, expect, it } from "vitest"

describe("pre-push hook", () => {
  it("explains how to install the required Node version when nvm use fails", () => {
    const home = mkdtempSync(join(tmpdir(), "pre-push-test-"))
    try {
      mkdirSync(join(home, ".nvm"))
      writeFileSync(
        join(home, ".nvm", "nvm.sh"),
        'nvm() { echo "Node version not installed"; return 3; }\n',
      )

      const result = spawnSync("sh", [resolve(".husky/pre-push")], {
        encoding: "utf8",
        env: { ...process.env, HOME: home },
      })

      expect(result.status).toBe(1)
      expect(result.stdout).toContain("Node version not installed")
      expect(result.stdout).toContain("Run 'nvm install' and retry")
      expect(result.stdout).not.toContain("Running tests")
    } finally {
      rmSync(home, { recursive: true, force: true })
    }
  })
})
