# DataLab series copy editing

Use this workflow for editorial updates to the DataLab notebook series:

- Find the relevant series in `src/content/series/*.mdx` by searching for the current copy, not by relying on notebook or series titles.
- Edit only the frontmatter `excerpt` and the MDX body unless the request explicitly asks for title or notebook metadata changes.
- Use sentence case and British spelling. Preserve proper names, acronyms, and code identifiers; keep the product names `Impresso Data` and `Impresso Models`.
- Check the series schema in `src/content.config.ts`, review the diff to confirm unrelated metadata is unchanged, and run `npm run check`.
