import { pullRequestOf, findMarked } from "./comment.mjs";

// The comment of the pull request through the REST API of GitHub, with fetch: no gh, no dependencies,
// so it works on a self-hosted runner too. Returns what happened, for the log; never throws for a
// missing permission or pull request, since a comment that cannot be posted does not fail the run.
export async function upsertComment({ api, repo, token, eventName, event, sha, marker, body }) {
  const request = async (method, path, data) => {
    const response = await fetch(`${api}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(data ? { "Content-Type": "application/json" } : {}) },
      body: data ? JSON.stringify(data) : undefined,
    });
    if (!response.ok) throw Object.assign(new Error(`${method} ${path}: ${response.status} ${await response.text()}`), { status: response.status });
    return response.json();
  };

  try {
    const target = pullRequestOf(eventName, event, sha);
    let number = target.number;
    if (!number) {
      const pulls = await request("GET", `/repos/${repo}/commits/${target.sha}/pulls`);
      number = pulls.find((p) => p.state === "open")?.number;
      if (!number) return { posted: false, reason: `no open pull request has the commit ${target.sha}` };
    }

    for (let page = 1; ; page++) {
      const comments = await request("GET", `/repos/${repo}/issues/${number}/comments?per_page=100&page=${page}`);
      const marked = findMarked(comments, marker);
      if (marked) {
        await request("PATCH", `/repos/${repo}/issues/comments/${marked.id}`, { body });
        return { posted: true, reason: `updated the comment of pull request #${number}` };
      }
      if (comments.length < 100) break;
    }
    await request("POST", `/repos/${repo}/issues/${number}/comments`, { body });
    return { posted: true, reason: `commented on pull request #${number}` };
  } catch (err) {
    // A pull request from a fork gets a token that cannot write
    const hint = err.status === 403 || err.status === 404 ? " (the token cannot write to the pull request: a pull request from a fork, or a workflow without `permissions: pull-requests: write`)" : "";
    return { posted: false, reason: `${err.message}${hint}` };
  }
}
