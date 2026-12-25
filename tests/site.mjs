import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const TEMPLATES = ["classic", "letter", "sign", "steps"];
export const CONTACT = "offers@example.com";
export const WEB3FORMS = "https://api.web3forms.com/submit";

/** Runs build.sh in a throwaway copy of the repo, with only the given variables set. */
export function build(env = {}, { localConfig } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "parking-"));
  try {
    cpSync(join(ROOT, "build.sh"), join(dir, "build.sh"));
    cpSync(join(ROOT, "templates"), join(dir, "templates"), { recursive: true });
    if (localConfig) writeFileSync(join(dir, "config.js"), localConfig);
    const run = spawnSync("sh", ["build.sh"], { cwd: dir, env: { PATH: process.env.PATH, ...env }, encoding: "utf8" });
    const read = (name) => {
      const path = join(dir, "dist", name);
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    };
    return { status: run.status, stderr: run.stderr, html: read("index.html"), configJs: read("config.js") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Evaluates a generated config.js and returns its LANDING_CONFIG as plain data. */
export function parseConfig(configJs) {
  const window = {};
  runInNewContext(configJs, { window });
  return JSON.parse(JSON.stringify(window.LANDING_CONFIG));
}

/**
 * Serves a build on any hostname and mocks everything else, so no request leaves the machine.
 * `configJs: "abort"` makes config.js fail to load, and `csp` sets a Content-Security-Policy on the page.
 * `web3forms` answers the form: a Playwright fulfill object, "abort" for a network failure or "hang" for no reply.
 */
export async function serve(page, template, { env = {}, localConfig, configJs, csp, web3forms = { json: { success: true } } } = {}) {
  const site = build({ TEMPLATE: template, CONTACT_EMAIL: CONTACT, WEB3FORMS_KEY: "test-key", ...env }, { localConfig });
  const seen = { external: [], offers: [] };
  let origin;
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.url() === WEB3FORMS) {
      seen.offers.push(request.postData() ?? "");
      if (web3forms === "abort") return route.abort();
      if (web3forms === "hang") return;
      return route.fulfill({ headers: { "access-control-allow-origin": "*" }, ...web3forms });
    }
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      origin = url.origin;
      return route.fulfill({ contentType: "text/html; charset=utf-8", headers: csp && { "content-security-policy": csp }, body: site.html });
    }
    if (url.origin === origin && url.pathname === "/config.js") {
      if (configJs === "abort") return route.abort();
      return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: site.configJs });
    }
    if (url.origin === origin && url.pathname === "/favicon.ico") return route.fulfill({ status: 404 });
    seen.external.push(request.url());
    return route.abort();
  });
  return seen;
}
