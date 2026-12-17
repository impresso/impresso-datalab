import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import { parse, stringify } from "yaml"

import {
  getLatestCommitFromUrl,
  getIpynbContentsFromUrl,
} from "../utils/githubApi.js"
import { extractMdFromIpynbCells, getTitleFromIpynb } from "../utils/ipynb.js"
import { getEnvVariables, projectRoot } from "./utils"

interface NotebookLink {
  href: string
  label: string
}

interface NotebookFrontmatter {
  githubUrl?: string
  sha?: string
  title?: string
  date?: string
  links?: NotebookLink[]
  googleColabUrl?: string
  [key: string]: unknown
}

interface NotebookCell {
  cell_type: string
  source?: string | string[]
  [key: string]: unknown
}

interface NotebookData {
  cells: NotebookCell[]
  metadata?: {
    kernelspec?: {
      language?: string
      [key: string]: unknown
    }
    [key: string]: unknown
  }
  [key: string]: unknown
}

interface GitHubCommit {
  sha: string
  commit: {
    author: {
      date: string
    }
  }
}

interface TitleExtractionResult {
  title: string
  source?: string[]
  cellIdx: number
}

const NOTEBOOKS_DIR = resolve(projectRoot, "src/content/notebooks")
const useColor = Boolean(process.stdout.isTTY && !process.env.NO_COLOR)
const bold = (value: string) => (useColor ? `\x1b[1m${value}\x1b[22m` : value)
const grey = (value: string) => (useColor ? `\x1b[90m${value}\x1b[39m` : value)
const warningText = (value: string) =>
  useColor ? `\x1b[33m${value}\x1b[39m` : value
const errorText = (value: string) =>
  useColor ? `\x1b[1;31m${value}\x1b[0m` : value

type NotebookUpdateResult = "updated" | "skipped" | "failed"

interface NotebookCliOptions {
  notebookToUpdate?: string
  force: boolean
  help: boolean
}

export function parseNotebookArgs(args: string[]): NotebookCliOptions {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      force: { type: "boolean", short: "f" },
      help: { type: "boolean", short: "h" },
    },
  })
  if (positionals.length > 1) {
    throw new Error("Provide at most one notebook filename")
  }
  return {
    notebookToUpdate: positionals[0],
    force: values.force ?? false,
    help: values.help ?? false,
  }
}

const helpText = `Usage: npm run update-notebooks -- [options] [filename.mdx]

Update all notebooks, or only the specified filename.

Options:
  -f, --force  Update even if the notebook's commit SHA is unchanged
  -h, --help   Show this help message

The FORCE_UPDATE environment variable also enables forced updates.`

function describeError(error: unknown, token: string): string {
  if (error instanceof Error) {
    return token ? error.message.split(token).join("[redacted]") : error.message
  }
  return "Unknown error"
}

function readFrontmatterFromMdx(content: string): NotebookFrontmatter | null {
  const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/)
  if (!frontmatterMatch) {
    return null
  }

  const parsed = parse(frontmatterMatch[1])
  if (!parsed || typeof parsed !== "object") {
    return null
  }

  return parsed as NotebookFrontmatter
}

function getGithubUrl(
  frontmatter: NotebookFrontmatter,
  content: string,
): string | null {
  if (
    typeof frontmatter.githubUrl === "string" &&
    frontmatter.githubUrl.trim()
  ) {
    return frontmatter.githubUrl.trim().replace(/"/g, "")
  }

  const fallbackMatch = content.match(/githubUrl:\s(https:\/\/.*)/)
  if (!fallbackMatch?.[1]) {
    return null
  }

  return fallbackMatch[1].replace(/"/g, "")
}

function toRawGitHubUrl(url: string): string {
  return url
    .replace("github.com", "raw.githubusercontent.com")
    .replace("/blob", "")
}

function toGoogleColabUrl(url: string): string {
  return `https://colab.research.google.com/${url.replace(/https:\/\/.*?github.com/, "github")}`
}

function removeNotebookTitleCell(
  cells: NotebookCell[],
  titleCellIndex: number,
  sourceWithoutTitle: string[] | undefined,
): NotebookCell[] {
  if (!Array.isArray(sourceWithoutTitle)) {
    return cells
  }

  return cells.map((cell, index) => {
    if (index !== titleCellIndex) {
      return cell
    }

    return {
      ...cell,
      source: sourceWithoutTitle,
    }
  })
}

async function updateOneNotebook(
  notebookFilename: string,
  index: number,
  total: number,
  token: string,
  force: boolean,
): Promise<NotebookUpdateResult> {
  const notebookPath = join(NOTEBOOKS_DIR, notebookFilename)
  console.info(
    `\n${bold(`[${index}/${total}] ${notebookFilename}`)} ${grey(notebookPath)}`,
  )

  if (!notebookFilename.endsWith(".mdx")) {
    console.warn(warningText("  Skipped: not an MDX file"))
    return "skipped"
  }

  try {
    const notebookMdx = readFileSync(notebookPath, "utf8")
    const frontmatter = readFrontmatterFromMdx(notebookMdx)
    if (!frontmatter) {
      console.warn(warningText("  Skipped: no frontmatter found"))
      return "skipped"
    }

    const githubUrl = getGithubUrl(frontmatter, notebookMdx)
    if (!githubUrl) {
      console.warn(warningText("  Skipped: no githubUrl found"))
      return "skipped"
    }

    console.info(`  GitHub URL: ${grey(githubUrl)}`)

    const commit = (await getLatestCommitFromUrl(
      githubUrl,
    )) as GitHubCommit | null
    if (!commit) {
      console.warn(
        warningText("  Skipped: no commit found; check the GitHub URL"),
      )
      return "skipped"
    }

    if (!force && frontmatter.sha === commit.sha) {
      console.warn(warningText("  Skipped: SHA is unchanged"))
      return "skipped"
    }

    console.info(
      `  Commit: ${grey(commit.sha)} ${grey(commit.commit.author.date)}`,
    )

    const ipynbUrl = toRawGitHubUrl(githubUrl)
    console.info(`  Notebook: ${grey(ipynbUrl)}`)

    const ipynb = (await getIpynbContentsFromUrl(ipynbUrl)) as NotebookData | null
    if (!ipynb) {
      console.warn(warningText("  Skipped: notebook could not be fetched"))
      return "skipped"
    }

    console.info(`  Found ${ipynb.cells.length} cells`)

    const titleResult = getTitleFromIpynb(
      ipynb.cells,
    ) as TitleExtractionResult | null
    if (!titleResult?.title) {
      console.warn(warningText("  Skipped: no heading found in notebook"))
      return "skipped"
    }

    const cellsWithoutTitle = removeNotebookTitleCell(
      ipynb.cells,
      titleResult.cellIdx,
      titleResult.source,
    )

    const { content, links } = extractMdFromIpynbCells(
      ipynb.metadata?.kernelspec ?? {},
      cellsWithoutTitle,
    ) as { content: string; links: NotebookLink[] }

    const nextFrontmatter: NotebookFrontmatter = {
      ...frontmatter,
      title: titleResult.title,
      sha: commit.sha,
      date: commit.commit.author.date,
      links,
      googleColabUrl: toGoogleColabUrl(githubUrl),
    }

    const nextMdx = `---\n${stringify(nextFrontmatter)}---\n\n${content}`
    writeFileSync(notebookPath, nextMdx, "utf8")

    console.info(`  Saved ${grey(notebookPath)}`)
    return "updated"
  } catch (error) {
    console.error(errorText(`  Failed: ${describeError(error, token)}`))
    return "failed"
  }
}

export async function updateNotebooks(
  notebookToUpdate?: string,
  force = false,
): Promise<boolean> {
  const isGitHubActions = process.env.GITHUB_ACTIONS === "true"
  const nodeEnv = process.env.NODE_ENV || "development"
  let tokenSource = "environment"
  const { GITHUB_TOKEN } = getEnvVariables(["GITHUB_TOKEN"], true, {
    loadDotenv: !isGitHubActions,
    envFiles: [".env", `.env.${nodeEnv}`, ".env.local", `.env.${nodeEnv}.local`],
    onSource: (key, source) => {
      if (key === "GITHUB_TOKEN") {
        tokenSource =
          source === "environment" ? source : relative(projectRoot, source)
      }
    },
  })
  const token = GITHUB_TOKEN?.trim() || ""
  const forceUpdate = force || Boolean(process.env.FORCE_UPDATE)

  const notebooks = readdirSync(NOTEBOOKS_DIR)
  const candidates = notebookToUpdate
    ? notebooks.filter((notebook) => notebook === notebookToUpdate)
    : notebooks

  console.info(bold("Updating notebooks"))
  console.info(
    `  GitHub token: ${grey(token ? "****" : "[not provided]")} ${grey(`(${tokenSource})`)}`,
  )
  console.info(`  Output: ${grey(NOTEBOOKS_DIR)}`)
  if (forceUpdate) {
    console.info("  Forced update: enabled")
  }
  if (notebookToUpdate) {
    console.info(`  Target: ${grey(notebookToUpdate)}`)
    if (!candidates.length) {
      console.warn(warningText(`  Skipped: target not found: ${notebookToUpdate}`))
    }
  }

  let updated = 0
  let skipped = 0
  let failed = 0
  for (let index = 0; index < candidates.length; index++) {
    const result = await updateOneNotebook(
      candidates[index],
      index + 1,
      candidates.length,
      token,
      forceUpdate,
    )
    if (result === "updated") updated++
    else if (result === "skipped") skipped++
    else failed++
  }

  if (notebookToUpdate && !candidates.length) skipped++

  console.info(
    `\n${bold("Finished")}  ${updated} updated, ${failed} failed, ${skipped} skipped`,
  )
  return failed === 0 && skipped === 0
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  Promise.resolve()
    .then(() => {
      const { notebookToUpdate, force, help } = parseNotebookArgs(
        process.argv.slice(2),
      )
      if (help) {
        console.info(helpText)
        return true
      }
      return updateNotebooks(notebookToUpdate, force)
    })
    .then((success) => {
      if (!success) process.exitCode = 1
    })
    .catch((error: unknown) => {
      console.error(
        errorText(
          `Failed to update notebooks: ${describeError(error, process.env.GITHUB_TOKEN?.trim() || "")}`,
        ),
      )
      process.exitCode = 1
    })
}
