import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// The CLI and the Chromium it launches load a page nobody here controls: the token that writes the
// comment stays in the process of the Action
test("the process of the CLI gets neither the inputs nor the token", () => {
  const temp = mkdtempSync(join(tmpdir(), "webperf-action-"));
  const output = join(temp, "output");
  const run = spawnSync(process.execPath, [here("../src/main.mjs")], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      RUNNER_TEMP: temp,
      GITHUB_OUTPUT: output,
      WEBPERF_CLI_DIR: here("./fixtures/fake-cli"),
      WEBPERF_INPUTS: JSON.stringify({ url: "http://127.0.0.1:8080/", "github-token": "secret-token", comment: "false" }),
    },
  });
  assert.equal(run.status, 0, run.stderr);
  assert.match(readFileSync(output, "utf8"), /inputs in env: false, token in env: false/);
});
