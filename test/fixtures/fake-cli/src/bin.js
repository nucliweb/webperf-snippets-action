// A stand-in for the CLI: its report says what the process could read from its environment
console.log(JSON.stringify({ issues: [], results: [], inputsInEnv: "WEBPERF_INPUTS" in process.env, tokenInEnv: Object.values(process.env).some((v) => v.includes("secret-token")) }));
