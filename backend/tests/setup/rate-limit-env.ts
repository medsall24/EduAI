// Tests choose the process-local store explicitly and never connect to PostgreSQL.
process.env["RATE_LIMIT_STORE"] = "memory";
process.env["TRUST_PROXY_HOPS"] = "";
