import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import YAML from "yaml";
import { generatePrivateKey } from "viem/accounts";
import { makePayer, pretradeCheck, buildUrl } from "../blockchainiq-pretrade-gate/scripts/lib.mjs";
import { mockFetch, sampleBrief } from "./testlib.js";

const root = path.resolve(import.meta.dirname, "..");
const skills = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, "SKILL.md")));

test("package ships at least three skills", () => {
  assert.deepEqual(skills.sort(), ["blockchainiq-event-risk", "blockchainiq-market-brief", "blockchainiq-pretrade-gate"]);
});

for (const s of skills) {
  test(`${s}: SKILL.md frontmatter, catalog.json and size limits follow the Bankr format`, () => {
    const md = fs.readFileSync(path.join(root, s, "SKILL.md"), "utf8");
    const m = md.match(/^---\n([\s\S]*?)\n---\n/);
    assert.ok(m, "frontmatter present");
    const fm = YAML.parse(m[1]);
    assert.equal(fm.name, s);
    assert.ok(fm.description.length > 40);
    assert.ok(fm.metadata?.clawdbot?.requires?.packages?.every((p) => /@\d+\.\d+\.\d+$/.test(p)), "packages pinned");
    assert.ok(md.length < 1_000_000);
    const cat = JSON.parse(fs.readFileSync(path.join(root, s, "catalog.json"), "utf8"));
    assert.equal(cat.schemaVersion, 1);
    assert.equal(cat.slug, s);
    assert.equal(cat.install.type, "bankr");
    assert.equal(cat.install.repoPath, s);
    assert.ok(cat.install.command.includes(`/tree/main/${s}`));
    for (const f of fs.readdirSync(path.join(root, s, "scripts"))) assert.ok(fs.statSync(path.join(root, s, "scripts", f)).size < 100_000);
  });
}

test("every skill carries an identical copy of lib.mjs", () => {
  const [a, ...rest] = skills.map((s) => fs.readFileSync(path.join(root, s, "scripts/lib.mjs"), "utf8"));
  for (const r of rest) assert.equal(r, a);
});

test("buildUrl adds event-risk params only for event-risk", () => {
  assert.equal(buildUrl("brief", { days: 3 }), "https://www.blockchainiq.co/api/x402/v1/brief");
  assert.equal(buildUrl("event-risk", { days: 7, minImportance: 2 }), "https://www.blockchainiq.co/api/x402/v1/event-risk?days=7&minImportance=2");
  assert.throws(() => buildUrl("nope"));
});

const bodies = { brief: { data: sampleBrief() }, "event-risk": { data: { events: [], highImportance: 0 } } };

test("local-key mode pays through x402 and returns the tx hash", async () => {
  const call = await makePayer({ X402_PRIVATE_KEY: generatePrivateKey() }, { fetchImpl: mockFetch(10000, { bodies }) });
  const out = await pretradeCheck(call, { now: new Date("2026-12-10T12:00:00Z") });
  assert.equal(out.verdict, "go");
  assert.deepEqual(out.settlements.map((s) => s.transaction), ["0xabc", "0xabc"]);
});

test("local-key mode refuses an over-cap quote", async () => {
  const call = await makePayer({ X402_PRIVATE_KEY: generatePrivateKey() }, { fetchImpl: mockFetch(1000000, { bodies }) });
  await assert.rejects(() => call("brief"));
});

test("bankr mode posts to /wallet/x402-pay with the cap and returns the upstream body", async () => {
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ success: true, status: 200, response: bodies.brief, paymentMade: { amountUsd: 0.01, network: "base", payTo: "0x617d" } }), { status: 200 });
  };
  const call = await makePayer({ BANKR_API_KEY: "bk_test" }, { fetchImpl });
  const out = await call("brief");
  assert.equal(seen[0].url, "https://api.bankr.bot/wallet/x402-pay");
  assert.equal(seen[0].headers["X-API-Key"], "bk_test");
  assert.deepEqual(seen[0].body, { url: "https://www.blockchainiq.co/api/x402/v1/brief", method: "GET", maxPaymentUsd: 0.05 });
  assert.equal(out.via, "bankr");
  assert.equal(out.settlement.amountUsd, 0.01);
  assert.equal(out.data.coins[0].symbol, "btc");
});

test("bankr mode surfaces a refused payment", async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ success: false, error: "Endpoint costs $0.5 which exceeds the maximum of $0.05.", reason: "PER_TX_LIMIT_EXCEEDED" }), { status: 400 });
  const call = await makePayer({ BANKR_API_KEY: "bk_test" }, { fetchImpl });
  await assert.rejects(() => call("brief"), /exceeds the maximum.*PER_TX_LIMIT_EXCEEDED/);
});

test("no payer configured gives a clear error", async () => {
  await assert.rejects(() => makePayer({}), /BANKR_API_KEY.*X402_PRIVATE_KEY/);
});

test("CLI scripts exit 1 with a readable error when nothing is configured", () => {
  for (const [s, f] of [["blockchainiq-market-brief", "brief.mjs"], ["blockchainiq-event-risk", "event-risk.mjs"], ["blockchainiq-pretrade-gate", "pretrade.mjs"]]) {
    const r = spawnSync("node", [path.join(root, s, "scripts", f)], { env: { PATH: process.env.PATH }, encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^error: no payer/);
  }
});
