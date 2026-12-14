import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// Runs src/main.mjs with the stand-in CLI of test/fixtures/fake-cli, as the composite step does
function runAction({ inputs = {}, env = {} } = {}) {
  const temp = mkdtempSync(join(tmpdir(), "webperf-action-"));
  const output = join(temp, "output");
  const summary = join(temp, "summary");
  writeFileSync(output, "");
  writeFileSync(summary, "");
  const run = spawnSync(process.execPath, [here("../src/main.mjs")], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      RUNNER_TEMP: temp,
      GITHUB_OUTPUT: output,
      GITHUB_STEP_SUMMARY: summary,
      WEBPERF_CLI_DIR: here("./fixtures/fake-cli"),
      WEBPERF_INPUTS: JSON.stringify({ url: "http://127.0.0.1:8080/", comment: "false", "fail-on-budget": "false", ...inputs }),
      ...env,
    },
  });
  return { code: run.status, stdout: run.stdout, stderr: run.stderr, outputs: parseOutputs(readFileSync(output, "utf8")), summary: readFileSync(summary, "utf8") };
}

// Reads $GITHUB_OUTPUT the way the runner does: `name=value` lines and `name<<DELIMITER` blocks that end
// at the first line equal to the delimiter
function parseOutputs(text) {
  const outputs = {};
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const heredoc = line.match(/^([^=<]+)<<(.+)$/);
    if (heredoc) {
      const [, name, delimiter] = heredoc;
      const body = [];
      i++;
      while (i < lines.length && lines[i] !== delimiter) body.push(lines[i++]);
      outputs[name] = body.join("\n");
    } else {
      const [name, ...rest] = line.split("=");
      outputs[name] = rest.join("=");
    }
  }
  return outputs;
}

test("exposes the markdown, the exit code of the CLI, the path of the report and the counts", () => {
  const { code, outputs } = runAction({ env: { FAKE_MARKDOWN: "## Results\n| LCP | 1s |" } });
  assert.equal(code, 0);
  assert.equal(outputs.markdown, "## Results\n| LCP | 1s |");
  assert.equal(outputs["exit-code"], "0");
  assert.equal(JSON.parse(readFileSync(outputs.report, "utf8")).markdown, "## Results\n| LCP | 1s |");
  assert.deepEqual([outputs.errors, outputs.warnings], ["0", "0"]);
});

test("text from the page cannot end the markdown early and add outputs", () => {
  const hostile = "line\nEOF\ninjected=pwned\nmarkdown<<EOF\nmore";
  const { outputs } = runAction({ env: { FAKE_MARKDOWN: hostile } });
  assert.deepEqual(Object.keys(outputs).sort(), ["errors", "exit-code", "markdown", "report", "warnings"]);
  assert.equal(outputs.markdown, hostile);
});

test("writes the markdown to the summary of the job", () => {
  const { summary } = runAction({ env: { FAKE_MARKDOWN: "## Summary me" } });
  assert.match(summary, /## Summary me/);
});

test("prints text from the page between stop-commands markers", () => {
  const { stdout } = runAction({ env: { FAKE_MARKDOWN: "::error::from the page" } });
  const [, token] = stdout.match(/^::stop-commands::(\S+)$/m) ?? [];
  assert.ok(token, "no stop-commands marker");
  assert.ok(stdout.indexOf(`::stop-commands::${token}`) < stdout.indexOf("::error::from the page"));
  assert.ok(stdout.indexOf("::error::from the page") < stdout.indexOf(`::${token}::`));
});

test("a CLI that fails gives its exit code and does not fail the step with fail-on-budget false", () => {
  const { code, outputs } = runAction({ env: { FAKE_EXIT: "1" } });
  assert.equal(code, 0);
  assert.equal(outputs["exit-code"], "1");
});

test("fails the step with the exit code of the CLI when fail-on-budget is true", () => {
  const { code, outputs } = runAction({ inputs: { "fail-on-budget": "true" }, env: { FAKE_EXIT: "1" } });
  assert.equal(code, 1);
  assert.equal(outputs["exit-code"], "1");
});

test("does not fail the step when fail-on-budget is true and the CLI passes", () => {
  assert.equal(runAction({ inputs: { "fail-on-budget": "true" } }).code, 0);
});

// The CLI and the Chromium it launches load a page nobody here controls: the token that writes the
// comment stays in the process of the Action
test("the process of the CLI gets neither the inputs nor the token", () => {
  const { code, outputs, stderr } = runAction({ inputs: { "github-token": "secret-token" } });
  assert.equal(code, 0, stderr);
  assert.equal(outputs.markdown, "inputs in env: false, token in env: false");
});
