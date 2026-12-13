import { test } from "node:test";
import assert from "node:assert/strict";
import { cliArgs, baselineUrl } from "../src/args.mjs";

// The inputs as action.yml gives them: every input is a string, empty when not set
const inputs = (overrides = {}) => ({
  url: "https://pr-12.example.dev/blog?page=2",
  workflow: "core-web-vitals",
  "budget-lcp": "auto",
  "budget-fcp": "",
  "budget-ttfb": "",
  "budget-cls": "auto",
  "budget-inp": "",
  "fail-on": "",
  baseline: "",
  runs: "auto",
  "max-runs": "auto",
  "fail-on-regression": "false",
  ...overrides,
});

test("measures the URL with the workflow, as JSON, with the default budgets of core-web-vitals", () => {
  assert.deepEqual(cliArgs(inputs()), ["https://pr-12.example.dev/blog?page=2", "--workflow", "core-web-vitals", "--json", "--budget-lcp", "2500", "--budget-cls", "0.1"]);
});

test("gives no default budget to a workflow that does not measure LCP or CLS, and keeps the budgets given", () => {
  assert.deepEqual(cliArgs(inputs({ workflow: "loading", "budget-ttfb": "800" })), ["https://pr-12.example.dev/blog?page=2", "--workflow", "loading", "--json", "--budget-ttfb", "800"]);
  assert.deepEqual(cliArgs(inputs({ "budget-lcp": "", "budget-cls": "" })), ["https://pr-12.example.dev/blog?page=2", "--workflow", "core-web-vitals", "--json"]);
});

test("passes --fail-on when it is given", () => {
  assert.ok(cliArgs(inputs({ "fail-on": "warning" })).join(" ").endsWith("--fail-on warning"));
});

test("with a live baseline, measures 5 runs a side and up to 7 for an inconclusive metric, on the same path", () => {
  const args = cliArgs(inputs({ baseline: "https://example.com", "budget-lcp": "", "budget-cls": "" }));
  assert.deepEqual(args, ["https://pr-12.example.dev/blog?page=2", "--workflow", "core-web-vitals", "--json", "--baseline", "https://example.com/blog?page=2", "--runs", "5", "--max-runs", "7"]);
});

test("with a baseline file, measures 5 runs and never more, and adds --fail-on-regression when asked", () => {
  const args = cliArgs(inputs({ baseline: "perf/baseline.json", "budget-lcp": "", "budget-cls": "", "fail-on-regression": "true" }));
  assert.deepEqual(args.slice(4), ["--baseline", "perf/baseline.json", "--runs", "5", "--fail-on-regression"]);
});

test("keeps the runs given, and adds no --max-runs when they leave no room for it", () => {
  const base = { baseline: "https://example.com", "budget-lcp": "", "budget-cls": "" };
  assert.deepEqual(cliArgs(inputs({ ...base, runs: "9" })).slice(6), ["--runs", "9"]);
  assert.deepEqual(cliArgs(inputs({ ...base, runs: "3" })).slice(6), ["--runs", "3"]);
  assert.deepEqual(cliArgs(inputs({ ...base, runs: "5", "max-runs": "9" })).slice(6), ["--runs", "5", "--max-runs", "9"]);
  assert.deepEqual(cliArgs(inputs({ ...base, "max-runs": "" })).slice(6), ["--runs", "5"]);
});

test("measures once without a baseline unless runs are given", () => {
  assert.ok(!cliArgs(inputs()).includes("--runs"));
  assert.deepEqual(cliArgs(inputs({ runs: "3", "budget-lcp": "", "budget-cls": "" })).slice(4), ["--runs", "3"]);
});

test("a baseline that is only an origin takes the path and query of the measured URL; one with a path is kept", () => {
  assert.equal(baselineUrl("https://pr-12.example.dev/blog?page=2", "https://example.com"), "https://example.com/blog?page=2");
  assert.equal(baselineUrl("https://pr-12.example.dev/blog", "https://example.com/"), "https://example.com/blog");
  assert.equal(baselineUrl("https://pr-12.example.dev/blog", "https://example.com/news"), "https://example.com/news");
  assert.equal(baselineUrl("https://pr-12.example.dev/", "https://example.com"), "https://example.com/");
  assert.equal(baselineUrl("https://pr-12.example.dev/blog", "baseline.json"), "baseline.json");
});

test("a URL that is missing is a usage error", () => {
  assert.throws(() => cliArgs(inputs({ url: "" })), /url/);
});
