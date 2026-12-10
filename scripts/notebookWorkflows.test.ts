import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { parse } from "yaml"
import { projectRoot } from "./utils"

describe("notebook update workflows", () => {
  it.each(["docker-build-publish.yml", "update-notebooks.yml"])(
    "disables Husky only for the automated commit in %s",
    (filename) => {
      const workflow = parse(
        readFileSync(resolve(projectRoot, ".github/workflows", filename), "utf8"),
      )
      const job = workflow.jobs.updateNotebooks
      const commit = job.steps.find((step: { uses?: string }) =>
        step.uses?.startsWith("stefanzweifel/git-auto-commit-action@"),
      )

      expect(workflow.env?.HUSKY).toBeUndefined()
      expect(job.env?.HUSKY).toBeUndefined()
      expect(commit?.env?.HUSKY).toBe(0)
      expect(
        job.steps.filter((step: { env?: { HUSKY?: unknown } }) =>
          step.env?.HUSKY !== undefined,
        ),
      ).toEqual([commit])
    },
  )
})
