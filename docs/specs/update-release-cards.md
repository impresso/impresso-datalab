# Updating corpus release cards

The release card updater downloads JSON files and writes the transformed cards
to `src/content/dataReleaseCards/`. Cards can be updated locally or through the
manual **Update Corpus Release Cards** GitHub Actions workflow.

## Configure the URLs

Set `DATA_RELEASE_CARD_URLS` to one or more direct JSON URLs separated by
commas. For example:

```dotenv
DATA_RELEASE_CARD_URLS="https://raw.githubusercontent.com/OWNER/REPO/refs/tags/v1/releases/card.json,https://raw.githubusercontent.com/OWNER/REPO/refs/tags/v2/releases/card.json"
```

Replace the example URLs with the actual card URLs. Spaces around entries are
trimmed. Each URL must end exactly in `.json`: a query string, fragment, or
other suffix causes it to be skipped and the command to fail. The GitHub
workflow additionally requires direct HTTPS URLs on `raw.githubusercontent.com`
and does not follow redirects. Local runs send the token to each configured
URL, so use only trusted sources.

## Update locally

1. Install the project dependencies if needed with `npm install`.
2. Set `DATA_RELEASE_CARD_URLS` and a `GITHUB_TOKEN` with read access to the
   source repositories, either in the shell environment or in a dotenv file in
   the project root. For example, in `.env.local`:

   ```dotenv
   DATA_RELEASE_CARD_URLS="https://raw.githubusercontent.com/OWNER/REPO/refs/tags/v1/releases/card.json"
   GITHUB_TOKEN=your_token
   ```

   Never commit the token or share it in logs.
3. From the project root, run:

   ```bash
   npm run update-data-release-cards
   ```

4. Check the summary and review the changed files in
   `src/content/dataReleaseCards/`. If needed, run `npm run check` to validate
   the content collection schema.

Shell environment variables take precedence over dotenv files. For variables
not set in the shell, later files in this list take precedence:

1. `.env`
2. `.env.local`
3. `.env.<NODE_ENV>`
4. `.env.<NODE_ENV>.local`

The last two files are considered only if `NODE_ENV` is set in the environment.
`NODE_ENV` selects filenames; it is not the GitHub token. The script prints the
source of `GITHUB_TOKEN` but masks its value by default. To display the first
and last four characters of a sufficiently long token, opt in explicitly:

```bash
npm run update-data-release-cards -- --show-token-fragments
```

Short tokens remain fully masked. Redact token fragments before sharing output.

## Update on GitHub

1. In the repository's **Settings > Secrets and variables > Actions**:
   - Add the repository variable `DATA_RELEASE_CARD_URLS` with the
     comma-separated direct GitHub raw JSON URLs.
   - Add the repository secret `PAT_GITHUB_TOKEN` with a fine-grained GitHub
     token that has read access to the source repositories. Do not put the
     token in the URL or repository variable.
2. Open **Actions > Update Corpus Release Cards**, select **Run workflow**,
   choose the branch to update, and start the workflow.
3. Check the run's summary and logs. If all URLs succeed, the workflow commits
   and pushes only release card JSON files to the selected branch. A protected
   branch or repository Actions permissions may prevent the push.

The workflow supplies `PAT_GITHUB_TOKEN` as `GITHUB_TOKEN` to the update step,
fully masks the token by default, and does not load local dotenv files.
The separate **Update Content Collections** workflow also runs the release
card script along with other updates, but does not explicitly pass the
`DATA_RELEASE_CARD_URLS` repository variable.

## Output and troubleshooting

- Each output filename is `<tag>-<basename>`, where `<tag>` is the segment
  immediately after `refs/tags/`, or `latest` when that pattern is absent.
  The example URLs above produce `v1-card.json` and `v2-card.json`. Two URLs
  with the same tag and basename overwrite the same file.
- Each successful request also writes its raw response to
  `logs/dataReleaseCard-<filename>.log.json`. The card's `id` is derived from
  the last two URL path segments, its keys are converted to camel case, and
  `impressoCorpusOverview.mediaStats` is copied to `npsStats` when present.
- Removing a URL does not remove a previously generated card; review obsolete
  files separately.
- Missing configuration, skipped URLs, or fetch failures make the command
  fail. Other URLs are still attempted, so a failed local run may leave some
  updated files. The GitHub workflow does not commit after a failed update.
- For an HTTP error, check the URL, token access and token source. For a GitHub
  workflow validation error, check that every URL meets the restrictions above.
