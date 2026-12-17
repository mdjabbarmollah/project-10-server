// Simple API smoke test: node scripts/smoke.mjs [baseUrl]
const base = process.argv[2] || "http://localhost:5000/api";
const checks = [
  ["GET", "/health"],
  ["GET", "/donations/public"],
  ["GET", "/auth/config"],
];

let failed = 0;
for (const [method, path] of checks) {
  try {
    const res = await fetch(`${base}${path}`, { method });
    const body = await res.json().catch(() => ({}));
    const ok = res.status < 500;
    console.log(`${ok ? "PASS" : "FAIL"} ${method} ${path} → ${res.status} ${body.message || ""}`);
    if (!ok) failed++;
  } catch (error) {
    console.log(`FAIL ${method} ${path} → ${error.message}`);
    failed++;
  }
}

console.log(failed === 0 ? "\nAll smoke checks passed." : `\n${failed} check(s) failed.`);
process.exit(failed ? 1 : 0);
