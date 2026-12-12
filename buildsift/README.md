# BuildSift
One local MCP server helps your coding assistant reuse repositories and individual skills while building a product. Requires Node.js 24. No npm install or paid model key is needed for the server.

## Connect once
On Windows run `buildsift\install.cmd` from a permanent checkout. It runs the tests, registers the absolute server path and checks the saved arguments. It also repairs entries with missing arguments. For manual setup in PowerShell from the repository root:

```powershell
codex mcp add buildsift -- node "$PWD\buildsift\server.mjs"
codex mcp get buildsift
```

Start a new Codex session. For Claude Code, run `claude mcp add --transport stdio --scope user buildsift -- node <absolute-server-path>` with the same absolute file path. For another stdio MCP client, set command to `node` and args to an array containing that absolute path. Keep the checkout in place.

Try: “Use BuildSift to build a Windows app that exports a vertical MP4 with editable Telugu captions. It must work locally. Compare viable options using the same clip, build the app in this workspace, and show me the export.”

## How selection works
The assistant breaks the request into capabilities. Discover searches PromptReel's retained daily/rising feed and GitHub for each use case. It reuses upstream descriptions, topics and language. Inspect reads only shortlisted repositories, resolves their exact commit, and returns their README, manifests and SKILL.md paths. Read_skill loads a selected instruction file at that revision.

The coding host checks licenses, installs project-local dependencies as needed, runs trials, and supplies their evidence to select. Define the same input, environment, required checks, and scoring rubric for every contender. Set priorityScore to the same unit for all candidates, higher is better (for latency use negative milliseconds). Use zero if there is no measured preference. Selection excludes missing or failed checks, ranks passing candidates by the measured priority, then by estimated integration minutes. A null winner means the host needs another candidate or must report the unmet checks. Host-provided evidence is not independently audited by the server.

The host uses the winning components to build the product, records revisions, skill paths and evidence in the project's buildsift.lock.json, and exercises the user's final workflow. The MCP service itself never executes downloaded repository code.

## Offline discovery and compatible combinations
The bundled starter index contains 22 GitHub snapshots with topic tags and links to the README at each revision. Live search extends this index. Unconfirmed terms are requirements to investigate. The offline metadata cannot establish runtime support. Set BUILDSIFT_OFFLINE=1 to skip network requests. Successful inspection responses are reused for one hour and pinned skill reads are cached by revision and path. An initial online read is required for full skill text.

For a pipeline, use assemble with stages in execution order. Each stage has a unique name, fixture identifier, required checks and trials. Add input, output and fixture to each select trial. Use precise interface names such as srt-utf8 or pcm16-16khz. The solver rejects incompatible neighbors, conflicting revisions and mismatched fixtures. It maximizes summed priority, then minimizes cumulative integration minutes and unique repositories. Use comparable priority units across stages. Only linear pipelines are supported. Test the integrated product separately.

## Running a local comparison
Run `node buildsift/benchmark.mjs comparison.json` from the project directory. The host supplies reviewed local adapters and a shared verifier. The CLI executes these programs with your account permissions. It accepts executable argument arrays, appending the input copy and output path to each. The verifier must write JSON such as `{"results":[{"check":"portrait","pass":true,"evidence":"360x640 PNG"}]}` to stdout. Use the following structure with your actual paths and 40-character revision IDs.

```json
{
  "input": "source.png",
  "extension": "png",
  "priority": "speed",
  "checks": ["portrait"],
  "verify": ["python", "verify.py"],
  "candidates": [
    {"name":"owner/project","sha":"REPLACE_WITH_COMMIT","cost":10,"command":["python","adapter.py"]}
  ]
}
```

Speed ranks a single run by elapsed milliseconds including program startup. Omit priority to use the verifier's numeric priorityScore. A fresh run directory stores input copies, artifacts and buildsift.lock.json with SHA-256 hashes, failed checks and the decision. The caller is responsible for matching installed programs to the declared source revisions. The runner checks output existence and integrity and relies on the verifier for product-specific correctness.

## Catalog freshness
The GitHub Actions workflow runs daily at 02:37 UTC after it lands on the default branch, with Actions and repository write permissions enabled. It retains earlier discoveries, updates star counts for tracked repositories, stores eight daily observations and excludes missing/archived projects from cached results. A missing previous day yields an unknown delta. Current revisions are resolved on inspection.

Local discovery checks the feeds on demand and hourly while the server stays open, refreshing each feed after 24 hours. Pull the checkout to receive scheduled snapshots. A private per-user cache can also be set with BUILDSIFT_CACHE. Feed failures preserve previous observations and are returned alongside results. Optional GITHUB_TOKEN raises API limits. The server passes the token only to GitHub API requests.

## Verify
```sh
node --test buildsift/test.mjs
node buildsift/server.mjs refresh
```
The refresh command reports per-feed status and exits nonzero on a failed feed.
