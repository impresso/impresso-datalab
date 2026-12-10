import { writeFileSync } from "node:fs"
import { relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { parseArgs } from "node:util"
import axios from "axios"
import {
  getResourceWithBearerToken,
  getEnvVariables,
  projectRoot,
  toCamelCase,
} from "./utils"
import type { DataReleaseCard } from "../src/types"

const useColor = Boolean(process.stdout.isTTY && !process.env.NO_COLOR)
const bold = (value: string) => (useColor ? `\x1b[1m${value}\x1b[22m` : value)
const grey = (value: string) => (useColor ? `\x1b[90m${value}\x1b[39m` : value)
const errorText = (value: string) =>
  useColor ? `\x1b[1;31m${value}\x1b[0m` : value

function describeError(error: unknown, token: string): string {
  if (axios.isAxiosError(error)) {
    if (error.response) return `HTTP ${error.response.status}`
    return error.code ? `Request failed (${error.code})` : "Request failed"
  }
  if (error instanceof Error) {
    return token ? error.message.split(token).join("[redacted]") : error.message
  }
  return "Unknown error"
}

interface UpdateOptions {
  showTokenFragments?: boolean
}

export async function updateDataReleaseCards({
  showTokenFragments = false,
}: UpdateOptions = {}) {
  const isGitHubActions = process.env.GITHUB_ACTIONS === "true"
  let tokenSource = "environment"
  const { DATA_RELEASE_CARD_URLS, GITHUB_TOKEN } = getEnvVariables(
    ["DATA_RELEASE_CARD_URLS", "GITHUB_TOKEN"],
    false,
    {
      loadDotenv: !isGitHubActions,
      onSource: (key, source) => {
        if (key === "GITHUB_TOKEN") {
          tokenSource =
            source === "environment" ? source : relative(projectRoot, source)
        }
      },
    },
  )
  const token = GITHUB_TOKEN.trim()
  const maskedToken =
    showTokenFragments && token.length >= 16
      ? `${token.slice(0, 4)}...${token.slice(-4)}`
      : "****"
  const entries = DATA_RELEASE_CARD_URLS.split(",").map((url) => url.trim())
  const urls = entries.filter((url) => url.endsWith(".json"))
  const skipped = entries.length - urls.length
  const directory = resolve(projectRoot, "src/content/dataReleaseCards")

  console.info(bold("Updating data release cards"))
  console.info(
    `  GitHub token: ${grey(maskedToken)} ${grey(`(${tokenSource})`)}`,
  )
  console.info(`  Output: ${grey(directory)}`)
  if (skipped) {
    console.warn(`  Skipped ${skipped} URL(s) not ending in .json`)
  }

  let succeeded = 0
  for (const url of urls) {
    const tagMatch = url.match(/refs\/tags\/([^/]+)/)
    const tag = tagMatch ? tagMatch[1] : "latest"
    const filename = tag + "-" + url.split("/").pop()
    const filepath = resolve(directory, filename)
    const rawFilepath = resolve(
      projectRoot,
      "logs",
      `dataReleaseCard-${filename}.log.json`,
    )

    console.info(`\n${bold(filename)} ${grey(url)}`)
    try {
      const data = await getResourceWithBearerToken<DataReleaseCard>(
        url,
        GITHUB_TOKEN,
        rawFilepath,
        { quiet: true, ...(isGitHubActions && { maxRedirects: 0 }) },
      )
      const transformedResponse = toCamelCase({
        ...data,
        id: url.replace(/^.*\/([^\/]+)\/([^\/]+)$/, "$1/$2"),
      })
      if (transformedResponse.impressoCorpusOverview?.mediaStats) {
        transformedResponse.impressoCorpusOverview.npsStats =
          transformedResponse.impressoCorpusOverview.mediaStats
      }
      writeFileSync(
        filepath,
        JSON.stringify(transformedResponse, null, 2),
        "utf-8",
      )
      succeeded++
      console.info(`  Saved ${grey(filepath)}`)
    } catch (error) {
      console.error(errorText(`  Failed: ${describeError(error, token)}`))
    }
  }

  console.info(
    `\n${bold("Finished")}  ${succeeded} succeeded, ${urls.length - succeeded} failed, ${skipped} skipped`,
  )
  return succeeded === urls.length && skipped === 0
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  Promise.resolve()
    .then(() => {
      const { values } = parseArgs({
        options: { "show-token-fragments": { type: "boolean" } },
      })
      return updateDataReleaseCards({
        showTokenFragments: values["show-token-fragments"],
      })
    })
    .then((success) => {
      if (!success) process.exitCode = 1
    })
    .catch((error: unknown) => {
      console.error(
        errorText(
          `Failed to update data release cards: ${describeError(error, process.env.GITHUB_TOKEN?.trim() || "")}`,
        ),
      )
      process.exitCode = 1
    })
}
