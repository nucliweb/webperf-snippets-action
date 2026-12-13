// The arguments of the webperf-snippets CLI for the inputs of the Action. Every input arrives as a
// string, empty when it is not set, and each value becomes one argument: the CLI runs without a shell,
// so a value with shell syntax stays plain text.

const isUrl = (value) => /^https?:\/\//i.test(value);

// A baseline that is only an origin, such as https://example.com, takes the path and query of the
// measured URL, so the preview of /blog compares with /blog in production. A baseline with a path, or a
// file, is kept as it is.
export function baselineUrl(url, baseline) {
  if (!isUrl(baseline)) return baseline;
  const base = new URL(baseline);
  if (base.pathname !== "/" || base.search || base.hash) return baseline;
  const measured = new URL(url);
  return `${base.origin}${measured.pathname}${measured.search}`;
}

// With a baseline, 5 runs a side give the comparison its statistics; with a live baseline, a metric
// inconclusive for the worse after them is measured up to 7 runs
const RUNS_WITH_BASELINE = 5;
const MAX_RUNS_WITH_LIVE_BASELINE = 7;

// "auto" is the default budget with the core-web-vitals workflow, the one that measures LCP and CLS, and
// no budget with the others: the CLI refuses a budget of a metric the workflow does not measure
function budget(args, option, value, workflow, auto) {
  const resolved = value === "auto" ? (workflow === "core-web-vitals" ? auto : "") : value;
  if (resolved) args.push(option, resolved);
}

export function cliArgs(inputs) {
  const url = inputs.url?.trim();
  if (!url) throw new Error("The url input is required: the URL of the page to measure");
  const workflow = inputs.workflow || "core-web-vitals";
  const args = [url, "--workflow", workflow, "--json"];

  budget(args, "--budget-lcp", inputs["budget-lcp"], workflow, "2500");
  budget(args, "--budget-fcp", inputs["budget-fcp"], workflow);
  budget(args, "--budget-ttfb", inputs["budget-ttfb"], workflow);
  budget(args, "--budget-cls", inputs["budget-cls"], workflow, "0.1");
  budget(args, "--budget-inp", inputs["budget-inp"], workflow);
  if (inputs["fail-on"]) args.push("--fail-on", inputs["fail-on"]);

  const baseline = inputs.baseline?.trim();
  const runsInput = inputs.runs || "auto";
  const runs = runsInput === "auto" ? (baseline ? String(RUNS_WITH_BASELINE) : "") : runsInput;
  if (baseline) args.push("--baseline", baselineUrl(url, baseline));
  if (runs) args.push("--runs", runs);

  if (baseline && isUrl(baseline)) {
    const maxRuns = inputs["max-runs"] === "auto" ? (Number(runs) >= RUNS_WITH_BASELINE && Number(runs) < MAX_RUNS_WITH_LIVE_BASELINE ? String(MAX_RUNS_WITH_LIVE_BASELINE) : "") : inputs["max-runs"];
    if (maxRuns) args.push("--max-runs", maxRuns);
  }
  if (baseline && inputs["fail-on-regression"] === "true") args.push("--fail-on-regression");
  return args;
}
