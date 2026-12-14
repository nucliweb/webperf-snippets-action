// A stand-in for the CLI: it exits with FAKE_EXIT, and its report carries FAKE_MARKDOWN and what the
// process could read from its environment
console.log(JSON.stringify({
  issues: [],
  results: [],
  markdown: process.env.FAKE_MARKDOWN,
  inputsInEnv: "WEBPERF_INPUTS" in process.env,
  tokenInEnv: Object.values(process.env).some((v) => v.includes("secret-token")),
}));
process.exit(Number(process.env.FAKE_EXIT ?? 0));
