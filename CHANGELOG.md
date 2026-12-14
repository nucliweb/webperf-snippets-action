# Changelog

All notable changes to the WebPerf Snippets Action. Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). `v1` follows the latest `v1.x.y`.

## [Unreleased]

## [1.0.0] - 2026-12-13

The Action in its own repository, with the report on the pull request: it measures a preview deploy against production in the same run and keeps one comment that says at the top whether the page got slower.

### Added
- Runs the `webperf-snippets` CLI on a URL with a workflow, budgets and `fail-on`, the inputs of the Action that lived in the repository of the CLI.
- `baseline`: compares the page with another one measured in the same run, such as production, or with the JSON of an earlier run. An origin alone takes the path and query of `url`. With a baseline, 5 runs a side, up to 7 for a metric inconclusive for the worse, and `fail-on-regression`.
- `comment`: one comment per pull request and `comment-key`, created or updated, with the verdict of the comparison at the top and the report folded below. The pull request comes from the event of a pull request, or from the commit of a `deployment_status` or `push`. Mentions and references in the text of the page are neutralized.
- Outputs `report` (the path of the JSON report), `errors` and `warnings`, besides `markdown` and `exit-code`.
- `cli-version` defaults to `1`, the latest 1.x of the CLI.

### Security
- The token that writes the comment stays in the process of the Action: the CLI and the Chromium it launches do not get it in their environment.
