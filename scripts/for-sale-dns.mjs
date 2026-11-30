#!/usr/bin/env node
// Adds the RFC 10023 record `_for-sale.<zone> TXT "v=FORSALE1;furi=https://<host>/"` to every
// domain attached to this Worker. Setup and variables: see "For-sale DNS record" in README.md.

import { readFileSync } from "node:fs";

const API = "https://api.cloudflare.com/client/v4";
const TOKEN = process.env.FOR_SALE_DNS_TOKEN;
const DRY_RUN = process.argv.includes("--dry-run");
const RECORD_NAME = "_for-sale";
const TTL = 3600; // RFC 10023 recommends 3600 seconds or less.

async function cf(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.success) {
    const errors = (body.errors || []).map((e) => `${e.code}: ${e.message}`).join("; ");
    throw new Error(`${init.method || "GET"} ${path} failed (HTTP ${res.status}) ${errors}`);
  }
  return body.result;
}

function workerName() {
  if (process.env.WORKER_NAME) return process.env.WORKER_NAME;
  const match = readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8").match(/"name"\s*:\s*"([^"]+)"/);
  if (!match) throw new Error('No "name" in wrangler.jsonc; set WORKER_NAME.');
  return match[1];
}

async function accountId() {
  if (process.env.CLOUDFLARE_ACCOUNT_ID) return process.env.CLOUDFLARE_ACCOUNT_ID;
  const accounts = await cf("/accounts");
  if (accounts.length !== 1) throw new Error(`The token sees ${accounts.length} accounts; set CLOUDFLARE_ACCOUNT_ID.`);
  return accounts[0].id;
}

async function main() {
  if (!TOKEN) {
    console.log("FOR_SALE_DNS_TOKEN is not set; skipping the _for-sale DNS records.");
    return;
  }

  const service = workerName();
  const account = await accountId();
  const domains = await cf(`/accounts/${account}/workers/domains?service=${encodeURIComponent(service)}`);
  // One record per zone; furi points at the apex if it's attached, else at an attached subdomain the Worker serves.
  const zones = new Map();
  for (const d of domains) {
    if (!zones.has(d.zone_id) || d.hostname === d.zone_name) zones.set(d.zone_id, { zone: d.zone_name, host: d.hostname });
  }
  if (zones.size === 0) {
    console.log(`No custom domains attached to the "${service}" Worker.`);
    return;
  }

  let failed = 0;
  for (const [zoneId, { zone, host }] of zones) {
    const name = `${RECORD_NAME}.${zone}`;
    const content = `v=FORSALE1;furi=https://${host}/`;
    try {
      // Any record already at the name (TXT of any content, or a CNAME) is left alone.
      const existing = await cf(`/zones/${zoneId}/dns_records?name=${encodeURIComponent(name)}`);
      if (existing.length > 0) {
        console.log(`exists   ${name} (left alone)`);
        continue;
      }
      if (DRY_RUN) {
        console.log(`would add ${name} TXT "${content}"`);
        continue;
      }
      await cf(`/zones/${zoneId}/dns_records`, {
        method: "POST",
        body: JSON.stringify({ type: "TXT", name, content: `"${content}"`, ttl: TTL, comment: "RFC 10023 for-sale record, managed by domain-parking-page" }),
      });
      console.log(`added    ${name} TXT "${content}"`);
    } catch (err) {
      failed++;
      console.error(`failed   ${name}: ${err.message}`);
    }
  }
  // Warn only: the Worker is already deployed, so a DNS hiccup must not mark the build as failed.
  if (failed) console.warn(`Warning: ${failed} _for-sale record(s) could not be added; see above.`);
}

main().catch((err) => {
  console.warn(`Warning: _for-sale DNS records not updated: ${err.message}`);
});
