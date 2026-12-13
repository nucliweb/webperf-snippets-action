import { test } from "node:test";
import assert from "node:assert/strict";
import { neutralize, markerOf, commentBody, pullRequestOf, findMarked, MAX_COMMENT } from "../src/comment.mjs";

test("a mention or a reference in the text of the page notifies no one and links nothing", () => {
  assert.equal(neutralize("by @octocat and @org/team, see #12 and owner/repo#34"), "by @&#8203;octocat and @&#8203;org/team, see #&#8203;12 and owner/repo#&#8203;34");
  assert.equal(neutralize("## Title\n| #main-heading | a@ |"), "## Title\n| #main-heading | a@ |");
});

test("the marker names the comment by its key, and text from the key cannot close the HTML comment", () => {
  assert.equal(markerOf("core-web-vitals /blog"), "<!-- webperf-snippets-action: core-web-vitals /blog -->");
  assert.equal(markerOf("a --> b"), "<!-- webperf-snippets-action: a  b -->");
});

const MARKDOWN = ["## WebPerf Results — https://pr-12.example.dev/", "**❌ Regressed against https://example.com/: LCP ▲ +380ms (+18%)**", "", "> Navigated in 900ms", "", "### Results", "| LCP | 2.48s |"].join("\n");

test("with a baseline, the title and the verdict show, and the rest of the report folds", () => {
  const body = commentBody({ markdown: MARKDOWN, folded: true, marker: "<!-- m -->" });
  assert.equal(
    body,
    ["<!-- m -->", "## WebPerf Results — https://pr-12.example.dev/", "**❌ Regressed against https://example.com/: LCP ▲ +380ms (+18%)**", "", "<details><summary>Full report</summary>", "", "> Navigated in 900ms", "", "### Results", "| LCP | 2.48s |", "", "</details>"].join("\n")
  );
});

test("without a baseline, the whole report shows", () => {
  assert.equal(commentBody({ markdown: MARKDOWN, folded: false, marker: "<!-- m -->" }), `<!-- m -->\n${MARKDOWN}`);
});

test("a report over the limit of a comment is cut, and says where the whole one is", () => {
  const body = commentBody({ markdown: `## T\n**✅ ok**\n\n${"x".repeat(MAX_COMMENT)}`, folded: true, marker: "<!-- m -->" });
  assert.ok(body.length <= MAX_COMMENT);
  assert.match(body, /The report was cut: the whole one is in the summary of the job\.\n\n<\/details>$/);
});

test("the pull request comes from the event of a pull request, or else from the commit", () => {
  assert.deepEqual(pullRequestOf("pull_request", { pull_request: { number: 12 } }, "abc"), { number: 12 });
  assert.deepEqual(pullRequestOf("pull_request_target", { pull_request: { number: 7 } }, "abc"), { number: 7 });
  assert.deepEqual(pullRequestOf("deployment_status", { deployment: { sha: "d3p" } }, "abc"), { sha: "d3p" });
  assert.deepEqual(pullRequestOf("push", {}, "abc"), { sha: "abc" });
});

test("finds the comment with the marker, the first one", () => {
  const comments = [
    { id: 1, body: "LGTM" },
    { id: 2, body: "<!-- m -->\n## old" },
    { id: 3, body: "<!-- m -->\n## older" },
  ];
  assert.equal(findMarked(comments, "<!-- m -->").id, 2);
  assert.equal(findMarked([{ id: 1, body: "quoting <!-- m -->" }], "<!-- m -->"), undefined);
});
