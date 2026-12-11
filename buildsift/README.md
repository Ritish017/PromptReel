# BuildSift
One local MCP server helps your coding assistant reuse repositories and individual skills while building a product. Requires Node.js 24. No npm install or paid model key is needed for the server.

## Connect once
From the PromptReel checkout in PowerShell:

```powershell
codex mcp add buildsift -- node (Resolve-Path ./buildsift/server.mjs).Path
codex mcp get buildsift
```

Start a new Codex session. For Claude Code, run `claude mcp add --transport stdio --scope user buildsift -- node <absolute-server-path>` with the same absolute file path. For another stdio MCP client, set command to `node` and args to an array containing that absolute path. Keep the checkout in place.

Try: "Use BuildSift to build a Windows app that exports a vertical MP4 with editable Telugu captions. It must work locally. Compare viable options using the same clip, build the app in this workspace, and show me the export."

## How selection works
The assistant breaks the request into capabilities. Discover searches PromptReel's retained daily/rising feed and GitHub for each use case. It reuses upstream descriptions, topics and language. Inspect reads only shortlisted repositories, resolves their exact commit, and returns their README, manifests and SKILL.md paths. Read_skill loads a selected instruction file at that revision.

The coding host checks licenses, installs project-local dependencies as needed, runs trials, and supplies their evidence to select. Define the same input, environment, required checks, and scoring rubric for every contender. Set priorityScore to the same unit for all candidates, higher is better (for latency use negative milliseconds). Use zero if there is no measured preference. Selection excludes missing or failed checks, ranks passing candidates by the measured priority, then by estimated integration minutes. A null winner means the host needs another candidate or must report the unmet checks. Host-provided evidence is not independently audited by the server.

The host uses the winning components to build the product, records revisions, skill paths and evidence in the project's buildsift.lock.json, and exercises the user's final workflow. The MCP service itself never executes downloaded repository code.

## Catalog freshness
The GitHub Actions workflow runs daily at 02:37 UTC after it lands on the default branch, with Actions and repository write permissions enabled. It retains earlier discoveries, updates star counts for tracked repositories, stores eight daily observations and excludes missing/archived projects from cached results. A missing previous day yields an unknown delta. Current revisions are resolved on inspection.

Local discovery checks the feeds on demand and hourly while the server stays open, refreshing each feed after 24 hours. Pull the checkout to receive scheduled snapshots. A private per-user cache can also be set with BUILDSIFT_CACHE. Feed failures preserve previous observations and are returned alongside results. Optional GITHUB_TOKEN raises API limits. The server passes the token only to GitHub API requests.

## Verify
```sh
node --test buildsift/test.mjs
node buildsift/server.mjs refresh
```
The refresh command reports per-feed status and exits nonzero on a failed feed.
