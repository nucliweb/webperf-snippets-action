// Runs the webperf-snippets CLI once, as JSON, and makes the markdown of the report from it with the
// reporter of the same CLI, so the page is not measured twice. Then exposes the outputs, writes the
// summary of the job and, when asked, the comment of the pull request.
//
// The inputs arrive as one JSON environment variable, never interpolated into a script, and the CLI runs
// without a shell. The report carries text of the measured page, so it is untrusted: it goes to
// $GITHUB_OUTPUT with a random delimiter, and to the log between stop-commands markers, so no text in it
// can add outputs or run a workflow command such as ::add-mask::.
import { spawnSync } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { cliArgs } from "./args.mjs";
import { commentBody, markerOf } from "./comment.mjs";
import { upsertComment } from "./github.mjs";

const env = process.env;
const inputs = JSON.parse(env.WEBPERF_INPUTS || "{}");
const cliDir = env.WEBPERF_CLI_DIR;
const reportPath = join(env.RUNNER_TEMP || ".", "webperf-report.json");
const token = () => randomBytes(16).toString("hex");

let args;
try {
  args = cliArgs(inputs);
} catch (err) {
  console.log(`::error::${err.message}`);
  process.exit(2);
}

// The inputs carry the token that writes the comment. The CLI gets them as arguments, the ones it needs,
// and not the variable: the token never reaches its process or the Chromium it launches
const { WEBPERF_INPUTS: _inputs, ...cliEnv } = env;
const run = spawnSync(process.execPath, [join(cliDir, "src/bin.js"), ...args], { stdio: ["ignore", "pipe", "inherit"], maxBuffer: 256 * 1024 * 1024, env: cliEnv });
const code = run.status ?? 1;
const stdout = run.stdout?.toString() ?? "";
writeFileSync(reportPath, stdout);

let report = null;
try {
  report = JSON.parse(stdout);
} catch {
  // A usage error or a run that failed before measuring writes no JSON; its reason is on stderr, above
}

let markdown;
if (report) {
  const { reportMarkdown } = await import(pathToFileURL(join(cliDir, "src/reporters/markdown.js")).href);
  markdown = reportMarkdown(report);
} else {
  markdown = `## WebPerf Results — ${inputs.url}\n\nThe CLI exited with code ${code} before writing a report: its reason is in the log of the job.`;
}
const issues = report?.issues ?? [];
const count = (severity) => issues.filter((i) => i.severity === severity).length;

const stop = `webperf_stop_${token()}`;
console.log(`::stop-commands::${stop}`);
console.log(markdown);
console.log(`::${stop}::`);

if (env.GITHUB_OUTPUT) {
  const delimiter = `webperf_${token()}`;
  appendFileSync(
    env.GITHUB_OUTPUT,
    [`markdown<<${delimiter}`, markdown, delimiter, `exit-code=${code}`, `report=${reportPath}`, `errors=${count("error")}`, `warnings=${count("warning")}`, ""].join("\n")
  );
}
if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);

if (inputs.comment === "true") {
  if (!report) {
    console.log("::warning::No comment on the pull request: the CLI wrote no report");
  } else {
    const path = new URL(inputs.url).pathname;
    const marker = markerOf(inputs["comment-key"] || `${inputs.workflow || "core-web-vitals"} ${path}`);
    const event = env.GITHUB_EVENT_PATH ? JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) : {};
    const outcome = await upsertComment({
      api: env.GITHUB_API_URL || "https://api.github.com",
      repo: env.GITHUB_REPOSITORY,
      token: inputs["github-token"],
      eventName: env.GITHUB_EVENT_NAME,
      event,
      sha: env.GITHUB_SHA,
      marker,
      body: commentBody({ markdown, folded: Boolean(report.baseline), marker }),
    });
    console.log(outcome.posted ? outcome.reason : `::warning::No comment on the pull request: ${outcome.reason}`);
  }
}

if (inputs["fail-on-budget"] !== "false" && code !== 0) process.exit(code);
