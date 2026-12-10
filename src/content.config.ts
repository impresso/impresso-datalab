import { defineCollection, reference } from "astro:content"
import { glob, file } from "astro/loaders"
import { z } from "astro/zod"
import {
  Requirements,
  Features,
  SeriesCategories,
  SeriesPositions,
  PlanIcons,
  NotebookLevels,
  NotebookLevelBeginner,
  Plans,
} from "./constants"

const datasets = defineCollection({
  loader: file("src/content/datasets.json"),
  schema: z.object({
    id: z.string(),
    associatedPartner: z.string(),
    mediaId: z.string(),
    mediaTitle: z.string(),
    timePeriod: z.string(),
    startYear: z.number(),
    endYear: z.number(),
    media: z.string(),
    medium: z.string(),
    copyright: z.string(),
    permittedUse: z.string(),
    minimumUserPlanRequiredToExploreInWebapp: z.string(),
    minimumUserPlanRequiredToExportTranscripts: z.string(),
    minimumUserPlanRequiredToExportIllustration: z.string(),
    partnerBitmapIndex: z.number(),
  }),
})

// shared shape of every entry in impressoEnrichments
const enrichment = z.object({
  models: z.array(z.any()),
  enrichmentStats: z.any().optional(),
})

const dataReleaseCards = defineCollection({
  loader: glob({ pattern: "*.json", base: "./src/content/dataReleaseCards" }),
  schema: z.object({
    id: z.string(),
    releaseName: z.string(),
    releaseVersion: z.string(),
    impressoCorpusOverview: z.object({
      npsStats: z.object({
        titles: z.number(),
        issues: z.number(),
        pages: z.number(),
        contentItems: z.number(),
        images: z.number(),
        tokens: z.number(),
      }),
    }),
    impressoEnrichments: z.object({
      lingproc: enrichment,
      langident: enrichment.optional(),
      textreuse: enrichment,
      entities: enrichment,
      newsagencies: enrichment.optional(),
      topics: enrichment,
      ocrqa: enrichment.optional(),
      embImages: enrichment,
      embDocs: enrichment,
    }),
  }),
})

const notebooks = defineCollection({
  loader: glob({ pattern: "*.mdx", base: "./src/content/notebooks" }),
  schema: z.object({
    title: z.string().optional(),
    draft: z.boolean().optional(),
    searchable: z.boolean().default(true),
    url: z.url().optional(),
    langModel: z.string().optional(),
    githubUrl: z.url().optional(),
    googleColabUrl: z.url().optional(),
    sha: z.string().optional(),
    date: z.date().optional(),
    excerpt: z.string().optional(),
    tags: z.array(z.string()).optional(),
    links: z.array(z.object({ label: z.string(), href: z.url() })).optional(),
    showLinks: z.boolean().optional(),
    authors: z.array(reference("authors")).optional(),
    // plain strings to prevent a circular reference
    seealso: z.array(z.string()).optional(),
    levels: z
      .object({
        coding: z.enum(NotebookLevels as any).default(NotebookLevelBeginner),
        method: z.enum(NotebookLevels as any).default(NotebookLevelBeginner),
      })
      .default({
        coding: NotebookLevelBeginner,
        method: NotebookLevelBeginner,
      }),
  }),
})

const plans = defineCollection({
  loader: glob({ pattern: "*.mdx", base: "./src/content/plans" }),
  schema: z.object({
    title: z.string(),
    icon: z.string().optional(),
    // this is the plan identifier (group name in django) used in the PlanCard component
    // it should match the PlanGuest, PlanImpressoUser, PlanEducational, PlanResearcher constants
    // in src/constants.ts
    name: z.enum(Plans as any),
    ordering: z.number().min(0).default(0),
    features: z
      .array(
        z.object({
          ref: z.enum(Features as any).optional(),
          title: z.string().optional(),
          status: z.string().optional(),
          iconColor: z.string().optional(),
          icon: z.enum(PlanIcons as any).optional(),
        }),
      )
      .optional(),
    requirements: z.array(z.enum(Requirements as any)),
  }),
})

const authors = defineCollection({
  loader: file("./src/content/authors.yaml"),
  schema: z.object({
    name: z.string(),
    url: z.url().optional(),
  }),
})

const associatedPartners = defineCollection({
  loader: glob({ pattern: "*.yaml", base: "./src/content/associatedPartners" }),
  schema: z.object({
    name: z.string(),
    url: z.url(),
  }),
})

const pagesContents = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/pagesContents" }),
  schema: z.object({
    title: z.string(),
    modalTitle: z.string().optional(),
    excerpt: z.string().optional(),
  }),
})

const dataProviders = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/dataProviders" }),
  schema: z.object({
    title: z.string(),
    acronym: z.string(),
    type: z.string(),
    provider: z.string(),
    links: z
      .array(
        z.object({
          label: z.string(),
          url: z.url(),
          access: z.string().optional(),
          description: z.string().optional(),
        }),
      )
      .optional(),
    Reference: z.string().optional(),
  }),
})

/**
 * A subset of the Huggingface REST api response for Spaces.
 *
 **/
export const huggingfaceSpaces = defineCollection({
  loader: file("./src/content/hfSpaces.yaml"),
  schema: z.object({
    id: z.string(),
    author: z.string(),
    lastModified: z.date(),
    cardData: z.object({
      title: z.string(),
      short_description: z.string(),
      emoji: z.string(),
      colorFrom: z.string(),
      colorTo: z.string(),
      sdk: z.string(),
      app_file: z.string(),
      pinned: z.boolean(),
      license: z.string(),
    }),
    host: z.url(),
    models: z.string().optional(),
    subdomain: z.string().default(""),
  }),
})

const tasks = defineCollection({
  loader: glob({ pattern: "*.mdx", base: "./src/content/tasks" }),
  schema: z.object({
    title: z.string(),
    draft: z.boolean().optional(),
    summary: z.string().optional(),
    tags: z.array(z.string()).optional(),
    license: z.string().optional(),
    date: z.date().optional(),
    publications: z.array(z.string()).optional(),
    notebooks: z.array(reference("notebooks")).optional(),
    huggingfaceSpaces: z.array(reference("huggingfaceSpaces")).optional(),
  }),
})

const series = defineCollection({
  loader: glob({ pattern: "*.mdx", base: "./src/content/series" }),
  schema: z.object({
    title: z.string(),
    excerpt: z.string(),
    category: z.array(z.enum(SeriesCategories as any)).optional(),
    position: z.enum(SeriesPositions as any).optional(),
    ordering: z.number().min(0).default(0),
    notebooks: z.array(reference("notebooks")).default([]),
    tasks: z.array(reference("tasks")).optional(),
    dataProviders: z.array(reference("dataProviders")).optional(),
  }),
})

// Export a single `collections` object to register the collections.
export const collections = {
  notebooks,
  authors,
  series,
  associatedPartners,
  plans,
  pagesContents,
  datasets,
  dataReleaseCards,
  dataProviders,
  tasks,
  huggingfaceSpaces,
}
