// Shared by the three Blockchain IQ skills. Zero dependencies in Bankr mode; local-key mode loads
// @x402/fetch, @x402/evm and viem on demand (declared in each SKILL.md under requires.packages).
export const BASE_URL = "https://www.blockchainiq.co/api/x402/v1";
export const BANKR_API = process.env.BANKR_API_URL ?? "https://api.bankr.bot";
export const DEFAULT_MAX_PER_CALL = 0.05; // USD
export const PATHS = { brief: "/brief", "event-risk": "/event-risk" };

export function buildUrl(resource, { days, minImportance } = {}) {
  const p = PATHS[resource];
  if (!p) throw new Error(`unknown resource "${resource}"`);
  const u = new URL(BASE_URL + p);
  if (resource === "event-risk") {
    if (days) u.searchParams.set("days", String(days));
    if (minImportance) u.searchParams.set("minImportance", String(minImportance));
  }
  return u.toString();
}

/**
 * Returns async call(resource, opts) -> { data, settlement, via }.
 *   BANKR_API_KEY set  -> Bankr's wallet pays through POST /wallet/x402-pay (needs a read-write key
 *                         with the Wallet API enabled); settlement is { amountUsd, network, payTo }.
 *   X402_PRIVATE_KEY   -> a local Base key signs a gasless EIP-3009 payment; settlement.transaction is the Base tx hash.
 * Any price above maxPerCall dollars is refused before anything is signed or paid.
 */
export async function makePayer(env = process.env, { fetchImpl = fetch, maxPerCall = Number(env.X402_MAX_PER_CALL ?? DEFAULT_MAX_PER_CALL) } = {}) {
  if (env.BANKR_API_KEY) {
    return async (resource, opts = {}) => {
      const res = await fetchImpl(`${env.BANKR_API_URL ?? BANKR_API}/wallet/x402-pay`, {
        method: "POST",
        headers: { "X-API-Key": env.BANKR_API_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ url: buildUrl(resource, opts), method: "GET", maxPaymentUsd: maxPerCall }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j.success === false) throw new Error(`Bankr x402-pay failed (HTTP ${res.status}): ${j.error ?? j.message ?? "unknown"}${j.reason ? ` [${j.reason}]` : ""}`);
      if (j.status !== 200) throw new Error(`Blockchain IQ ${resource} answered HTTP ${j.status}: ${JSON.stringify(j.response).slice(0, 200)}`);
      return { data: j.response?.data ?? j.response, settlement: j.paymentMade ?? null, via: "bankr" };
    };
  }
  if (env.X402_PRIVATE_KEY) {
    const [{ wrapFetchWithPayment, x402Client, decodePaymentResponseHeader }, { ExactEvmScheme }, { privateKeyToAccount }] = await Promise.all([
      import("@x402/fetch"), import("@x402/evm/exact/client"), import("viem/accounts"),
    ]);
    const k = env.X402_PRIVATE_KEY;
    const signer = privateKeyToAccount(k.startsWith("0x") ? k : `0x${k}`);
    const client = x402Client.fromConfig({
      schemes: [{ network: "eip155:8453", client: new ExactEvmScheme(signer) }],
      spendControls: { maxAmountPerPayment: maxPerCall },
    });
    const pay = wrapFetchWithPayment(fetchImpl, client);
    return async (resource, opts = {}) => {
      const res = await pay(buildUrl(resource, opts));
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`Blockchain IQ ${resource} failed: HTTP ${res.status} ${JSON.stringify(body).slice(0, 300)}`);
      const h = res.headers.get("payment-response");
      return { data: body.data ?? body, settlement: h ? decodePaymentResponseHeader(h) : null, via: "local-key" };
    };
  }
  throw new Error("no payer: set BANKR_API_KEY (Bankr wallet pays) or X402_PRIVATE_KEY (a Base key holding a few cents of USDC)");
}

const HOUR = 3600e3;

/** Offset (ms) of America/New_York from UTC at the given instant. */
function etOffsetMs(at) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York", hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(at).map((x) => [x.type, x.value]),
  );
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(at.getTime() / 1000) * 1000;
}

/** Convert a Blockchain IQ event date + US Eastern time ("HH:MM" or null) to a UTC Date. */
export function eventInstant(date, time) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time ?? "00:00").split(":").map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  let guess = wall - etOffsetMs(new Date(wall));
  guess = wall - etOffsetMs(new Date(guess)); // second pass settles DST edges
  return new Date(guess);
}

/**
 * Turn a market brief plus an event-risk calendar into a pre-trade verdict.
 *   hold    - a top-importance (3) event lands within 24h, or two or more within 48h
 *   caution - a top-importance event within 72h, a Blockchain IQ risk flag, or a violent move
 *   go      - nothing scheduled or flagged in the window
 * Pure function: no network, no wallet. `now` is injectable for tests.
 */
export function assessRisk({ brief, eventRisk }, { now = new Date(), bigMove24h = 8, bigMove7d = 20 } = {}) {
  const reasons = [];
  const events = [...(eventRisk?.events ?? []), ...(brief?.events ?? [])]
    .filter((e) => e?.date)
    .map((e) => ({ ...e, at: eventInstant(e.date, e.time) }))
    .filter((e) => e.at.getTime() >= now.getTime() - HOUR)
    .sort((a, b) => a.at - b.at);
  const seen = new Set();
  const upcoming = events.filter((e) => {
    const k = `${e.date}|${e.time}|${e.title}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
  const top = upcoming.filter((e) => e.importance === 3);
  const within = (e, h) => e.at.getTime() - now.getTime() <= h * HOUR;

  let verdict = "go";
  const raise = (v) => { if (v === "hold" || verdict === "go") verdict = v; };

  const t24 = top.filter((e) => within(e, 24));
  const t48 = top.filter((e) => within(e, 48));
  const t72 = top.filter((e) => within(e, 72));
  if (t24.length) { raise("hold"); reasons.push(`top-importance event within 24h: ${t24[0].title} (${t24[0].date} ${t24[0].time ?? "all day"} ET)`); }
  if (t48.length >= 2) { raise("hold"); reasons.push(`${t48.length} top-importance events within 48h`); }
  if (!t24.length && t72.length) { raise("caution"); reasons.push(`top-importance event within 72h: ${t72[0].title} (${t72[0].date})`); }

  for (const f of brief?.flags ?? []) { raise("caution"); reasons.push(`Blockchain IQ flag: ${f}`); }
  for (const c of brief?.coins ?? []) {
    if (Math.abs(c.change24h ?? 0) >= bigMove24h) { raise("caution"); reasons.push(`${String(c.symbol).toUpperCase()} moved ${c.change24h.toFixed(1)}% in 24h`); }
    else if (Math.abs(c.change7d ?? 0) >= bigMove7d) { raise("caution"); reasons.push(`${String(c.symbol).toUpperCase()} moved ${c.change7d.toFixed(1)}% in 7d`); }
  }
  if (!reasons.length) reasons.push("no top-importance events in the next 72h, no flags, no violent moves");

  return {
    verdict,
    reasons,
    nextTopEvent: top[0] ? { title: top[0].title, date: top[0].date, timeET: top[0].time ?? null, source: top[0].sourceUrl ?? null } : null,
    asOf: brief?.asOf ?? null,
    disclaimer: "Market data and analysis, not investment advice.",
  };
}

/** Buy the brief ($0.01) and event-risk ($0.05) and reduce them to a verdict. */
export async function pretradeCheck(call, { days = 3, now } = {}) {
  const b = await call("brief");
  const e = await call("event-risk", { days, minImportance: 2 });
  return {
    ...assessRisk({ brief: b.data, eventRisk: e.data }, { now }),
    settlements: [b.settlement, e.settlement].filter(Boolean),
    costUsd: 0.06,
  };
}

/** CLI wrapper: parse `--days N` / `--min-importance N`, run, print JSON, exit non-zero on error. */
export async function cli(run) {
  const args = process.argv.slice(2);
  const get = (f) => { const i = args.indexOf(f); return i >= 0 ? Number(args[i + 1]) : undefined; };
  try {
    const out = await run(await makePayer(), { days: get("--days"), minImportance: get("--min-importance") });
    console.log(JSON.stringify(out, null, 2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
