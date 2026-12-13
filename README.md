# WebPerf Snippets Action

A performance report on every pull request: the [WebPerf Snippets](https://webperf-snippets.net) CLI measures the preview deploy in Chromium, compares it with production, checks your budgets and posts one comment that says at the top whether the page got slower.

```markdown
## WebPerf Results — https://my-app-git-feature.vercel.app/blog
**❌ Regressed against https://example.com/blog: LCP ▲ +380ms (+18%)**

▸ Full report
```

No servers and no accounts: the Action installs the CLI and Chromium on the runner, and measures there.

## Compare the preview deploy with production

Vercel and Netlify create a [`deployment_status`](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#deployment_status) event when a preview is ready. This workflow measures each preview against the same path in production and comments on its pull request:

```yaml
name: Performance

on: deployment_status

jobs:
  perf:
    if: github.event.deployment_status.state == 'success' && !contains(github.event.deployment.environment, 'Production')
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
    steps:
      - uses: nucliweb/webperf-snippets-action@v1
        with:
          url: ${{ github.event.deployment_status.environment_url }}
          baseline: https://example.com
          comment: true
```

- `baseline` is the page to compare with. An origin alone, as here, takes the path and query of `url`, so the preview of `/blog` compares with `/blog` in production; a URL with a path is used as it is.
- Both pages are measured in the same run, their runs alternating, 5 each, so a runner that slows down moves both sides alike. A metric that regresses needs to beat its threshold and the evidence of the runs (p < 0.05); one that beats its threshold without that evidence is measured up to 7 runs a side before it is called inconclusive.
- The pull request is found by the commit of the deploy. A deploy of a branch without an open pull request is measured and gets no comment.
- The name of the production environment depends on the provider and the project: check the one in a deployment of your repository and adjust the `if`.

With another CI that deploys previews, create the `deployment_status` with the [REST API](https://docs.github.com/en/rest/deployments/statuses) (`state: success` and `environment_url`), or run the Action in the `pull_request` job that knows the URL:

```yaml
on: pull_request

jobs:
  perf:
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
    steps:
      # ... deploy the preview, with its URL in steps.deploy.outputs.url
      - uses: nucliweb/webperf-snippets-action@v1
        with:
          url: ${{ steps.deploy.outputs.url }}
          baseline: https://example.com
          comment: true
```

## Budgets without a baseline

Without `baseline`, the Action measures the page once and checks the budgets: LCP 2500 ms and CLS 0.1 with the `core-web-vitals` workflow, unless you set others.

```yaml
- uses: nucliweb/webperf-snippets-action@v1
  with:
    url: https://staging.example.com
    budget-lcp: "2000"
    budget-cls: "0.05"
```

## The comment

- One comment per pull request and `comment-key`, updated on each run. The key defaults to the workflow and the path of `url`, so several pages of one pull request get one comment each.
- With a baseline, the comment shows the title and the verdict, and folds the rest of the report: the comparison with its p-values, the results, the issues to fix and the budgets.
- It needs `permissions: pull-requests: write`. A pull request from a fork gets a token that cannot write: the run warns and does not fail, and the report stays in the summary of the job.
- The report carries text of the measured page. Mentions (`@name`) and references (`#123`) in it are broken with a zero-width space, so a page cannot notify anyone or link an issue.

## Fail or inform

The comparison informs by default. `fail-on-regression: true` fails the step when a metric regressed or an error is new against the baseline. Budgets, snippets that error and issues of severity `error` (or `warning` with `fail-on: warning`) fail the step too. `fail-on-budget: false` keeps the step green and leaves the decision to a later step with the `exit-code` output.

## Inputs

| Input | Default | Description |
|---|---|---|
| `url` | required | URL to measure, such as the preview deploy of the pull request |
| `workflow` | `core-web-vitals` | `core-web-vitals`, `loading`, `audit` or `interaction` |
| `baseline` | | The page to compare with (a URL, measured in the same run) or the `--json` output of an earlier run (a file) |
| `runs` | `auto` | Runs of each page, reported by their median: 5 with a baseline, 1 without |
| `max-runs` | `auto` | With a baseline URL, the runs each page goes up to when a metric is inconclusive for the worse: 7 when `runs` is 5 or 6 |
| `fail-on-regression` | `false` | Fail when a metric regressed or an error is new against the baseline |
| `budget-lcp` | `auto` | LCP budget in ms; `auto` is 2500 with `core-web-vitals` |
| `budget-fcp` | | FCP budget in ms, for `loading` |
| `budget-ttfb` | | TTFB budget in ms, for `loading` and `audit` |
| `budget-cls` | `auto` | CLS budget; `auto` is 0.1 with `core-web-vitals` |
| `budget-inp` | | INP budget in ms, for `interaction` |
| `fail-on` | | Issues that fail the run: `error` (the default of the CLI), `warning` or `never` |
| `fail-on-budget` | `true` | `false` keeps the step green whatever the exit code |
| `comment` | `false` | Post the report as a comment on the pull request |
| `comment-key` | | Tells apart the comments of several runs on one pull request |
| `github-token` | `github.token` | Token that posts the comment |
| `cli-version` | `1` | Version of the `webperf-snippets` CLI: the latest 1.x by default |

## Outputs

| Output | Description |
|---|---|
| `markdown` | The report as markdown |
| `exit-code` | `0` passed; `1` a budget exceeded, a snippet that errored, or a regression with `fail-on-regression`; `2` a usage error |
| `report` | Path of the JSON report of the CLI, for a later step or an agent |
| `errors` | Number of issues of severity error |
| `warnings` | Number of issues of severity warning |

## Versions

`v1` follows the latest `v1.x.y` of the Action, and the Action runs the latest 1.x of the CLI, so a major version of either cannot break a workflow that uses `@v1`. Pin a release, such as `@v1.0.0`, and `cli-version` to fix both.

## Security

The inputs reach the CLI as arguments, without a shell, and the report, which carries text of the measured page, goes to the outputs with a random delimiter and to the log between `stop-commands` markers, so no text in it can add outputs or run a workflow command. The token that writes the comment is not passed to the process of the CLI, which loads the page.

## License

MIT
