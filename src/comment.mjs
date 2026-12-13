// The comment of the pull request: one per pull request and key, found by a hidden marker and updated
// on each run instead of adding another.

// The limit of a comment on GitHub is 65536 characters; the rest of the report stays in the summary
export const MAX_COMMENT = 65000;
const CUT_NOTE = "\n\n> The report was cut: the whole one is in the summary of the job.";

// The report carries text of the measured page (selectors, messages, URLs). A zero-width space after
// "@" and after "#" before a number keeps it from mentioning a person or a team, or from linking an
// issue of any repository, which would notify its people and add a reference to its timeline.
// One pass, so the "#" of an inserted "&#8203;" is not escaped again
export const neutralize = (text) => text.replace(/@(?=[A-Za-z0-9])|#(?=\d)/g, "$&&#8203;");

// The key cannot close the HTML comment
export const markerOf = (key) => `<!-- webperf-snippets-action: ${key.replace(/--+>?/g, "")} -->`;

// With a baseline, the report starts with its title and the verdict of the comparison: they show, and
// the rest folds. Without one, the whole report shows, as the CLI writes it.
export function commentBody({ markdown, folded, marker }) {
  const text = neutralize(markdown);
  if (!folded) return cut(`${marker}\n${text}`, "");
  const lines = text.split("\n");
  const head = lines.slice(0, 2).join("\n");
  const rest = lines.slice(2).join("\n").replace(/^\n+/, "");
  return cut(`${marker}\n${head}\n\n<details><summary>Full report</summary>\n\n${rest}`, "\n\n</details>");
}

function cut(body, end) {
  if (body.length + end.length <= MAX_COMMENT) return body + end;
  return body.slice(0, MAX_COMMENT - CUT_NOTE.length - end.length) + CUT_NOTE + end;
}

// The event of a pull request names it; any other event, such as deployment_status or push, names a
// commit, whose open pull request the API finds
export function pullRequestOf(eventName, event, sha) {
  if (event?.pull_request?.number) return { number: event.pull_request.number };
  if (eventName === "deployment_status" && event?.deployment?.sha) return { sha: event.deployment.sha };
  return { sha };
}

export const findMarked = (comments, marker) => comments.find((c) => c.body?.startsWith(marker));
