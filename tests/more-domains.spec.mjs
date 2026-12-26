import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { CONTACT, ROOT, TEMPLATES, build, parseConfig, serve } from "./site.mjs";

const URL_ES = "http://ejemplo.cl/";
const LIST = "ejemplo.cl, example.com, ñandú.cl, xn--pia-8ma.example";
const MANY = Array.from({ length: 9 }, (_, i) => `ejemplo${i + 1}.cl`);
const links = (page) => page.locator("#others a").evaluateAll((all) => all.map((a) => [a.textContent, a.getAttribute("href")]));
const names = async (page) => (await links(page)).map(([name]) => name);
const languageButton = (page) => page.getByRole("button", { name: /^(EN|In English|English)$/ });

async function sendOffer(page) {
  await page.locator('[name="email"]').fill("visitor@example.com");
  await page.locator('[name="offer_usd"]').fill("750");
  await page.locator("details.more:not([open]) > summary").evaluateAll((all) => all.forEach((el) => el.click()));
  await page.locator('[name="name"]').fill("Visitante Prueba");
  await page.locator('[name="message"]').fill("Para un café");
  await page.getByRole("button", { name: /^Enviar (mi )?oferta$/ }).click();
}

for (const template of TEMPLATES) {
  test.describe(template, () => {
    test("is byte for byte the same build while no domain is listed", () => {
      const env = { TEMPLATE: template, CONTACT_EMAIL: CONTACT };
      const source = readFileSync(join(ROOT, "templates", template, "index.html"), "utf8");
      const off = build(env);

      expect(off.html).toBe(source.replaceAll("tu-correo@ejemplo.com", CONTACT));
      expect(off.configJs).not.toContain("otherDomains");
      for (const OTHER_DOMAINS of ["", " , ;\n", "https://ejemplo.cl/"]) {
        const { html, configJs } = build({ ...env, OTHER_DOMAINS });
        expect({ html, configJs }).toEqual({ html: off.html, configJs: off.configJs });
      }
    });

    test("only adds the section and its styles to the page", () => {
      const env = { TEMPLATE: template, CONTACT_EMAIL: CONTACT };
      const css = readFileSync(join(ROOT, "templates", template, "more-domains.css"), "utf8");
      const section = readFileSync(join(ROOT, "templates", "more-domains.html"), "utf8");
      const { html } = build({ ...env, OTHER_DOMAINS: LIST });

      expect(html).toContain(`<style>\n${css}</style>\n</head>`);
      expect(html).toContain(`</main>\n${section}`);
      expect(html.replace(`<style>\n${css}</style>\n`, "").replace(section, "")).toBe(build(env).html);
    });

    test("lists the other domains, readable and linked in punycode, in both languages", async ({ page }) => {
      const seen = await serve(page, template, { env: { OTHER_DOMAINS: LIST } });
      await page.goto(URL_ES, { waitUntil: "networkidle" });

      await expect(page.getByRole("complementary", { name: "Otros dominios en venta", exact: true })).toBeVisible();
      expect(await links(page)).toEqual([
        ["example.com", "https://example.com/"],
        ["ñandú.cl", "https://xn--and-6ma2c.cl/"],
        ["piña.example", "https://xn--pia-8ma.example/"],
      ]);
      await languageButton(page).click();
      await expect(page.getByRole("complementary", { name: "Other domains for sale", exact: true })).toBeVisible();
      expect(seen).toEqual({ external: [], offers: [] });
    });

    for (const url of ["http://ñandú.cl/", "http://www.xn--and-6ma2c.cl/", "http://localhost/?domain=ñandú.cl"]) {
      test(`leaves out the current domain on ${url}`, async ({ page }) => {
        await serve(page, template, { env: { OTHER_DOMAINS: `www.ñandú.cl ${LIST} XN--AND-6MA2C.cl` } });
        await page.goto(url);

        expect(await names(page)).toEqual(["ejemplo.cl", "example.com", "piña.example"]);
      });
    }

    test("shows no section when only the current domain is listed", async ({ page }) => {
      await serve(page, template, { env: { OTHER_DOMAINS: "ejemplo.cl" } });
      await page.goto(URL_ES);

      await expect(page.locator("#others")).toBeHidden();
    });

    for (const how of ["accepted", "rejected"]) {
      test(`sends the same offer with and without the section when it is ${how}`, async ({ page }) => {
        const results = [];
        for (const OTHER_DOMAINS of ["", LIST]) {
          const seen = await serve(page, template, { env: { OTHER_DOMAINS }, web3forms: { json: { success: how === "accepted" } } });
          await page.goto(URL_ES);
          await sendOffer(page);
          await expect(page.locator("main")).toContainText(how === "accepted" ? /recibid|me llegó|oferta enviada/i : /no se pudo enviar|no alcanzó a llegarme|no se envió|no pude/i, { useInnerText: true });
          await expect(page.locator("main")).not.toContainText("Enviando", { useInnerText: true });
          await expect(page.locator("#others")).toBeVisible({ visible: !!OTHER_DOMAINS });
          results.push({
            offers: seen.offers.map((body) => body.replaceAll(/-+WebKitFormBoundary\w+/g, "--")),
            text: await page.locator("main").innerText(),
            mailtos: await page.locator('a[href^="mailto:"]').evaluateAll((all) => all.map((a) => a.href)),
          });
          await page.unrouteAll();
        }

        expect(results[0].offers).toHaveLength(1);
        expect(results[1]).toEqual(results[0]);
      });
    }

    for (const colorScheme of ["light", "dark"]) {
      test.describe(() => {
        test.use({ colorScheme });
        test(`has no axe violations in ${colorScheme}, on a phone and on a desktop`, async ({ page }) => {
          await serve(page, template, { env: { OTHER_DOMAINS: `${LIST} ${"largo".repeat(12)}.example` } });
          for (const width of [320, 1280]) {
            await page.setViewportSize({ width, height: 800 });
            await page.goto(URL_ES);
            const { violations, incomplete } = await new AxeBuilder({ page })
              .include("#others")
              .options({ checks: { "color-contrast": { options: { ignorePseudo: true } } } })
              .analyze();
            expect([...violations, ...incomplete].map((v) => v.id)).toEqual([]);
            const boxes = await page.locator("#others a").evaluateAll((all) => all.map((a) => a.getBoundingClientRect().toJSON()));
            expect(boxes).toHaveLength(4);
            expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
            for (const { left, right, height } of boxes) {
              expect(left).toBeGreaterThanOrEqual(0);
              expect(right).toBeLessThanOrEqual(width);
              expect(height).toBeGreaterThanOrEqual(24);
            }
          }
        });
      });
    }

    test("can be reached and followed with the keyboard", async ({ page }) => {
      await serve(page, template, { env: { OTHER_DOMAINS: LIST } });
      await page.goto(URL_ES);
      await page.locator("main").locator("a:visible, button:visible, summary:visible").last().focus();
      const first = page.getByRole("link", { name: "example.com", exact: true });
      for (let i = 0; i < 20 && !(await first.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press("Tab");

      await expect(first).toBeFocused();
      const look = () => first.evaluate((el) => { const s = getComputedStyle(el); return [s.backgroundColor, s.outlineStyle === "none" ? "" : s.outlineColor]; });
      const focused = await look();
      await page.keyboard.press("Tab");
      await expect(page.getByRole("link", { name: "ñandú.cl", exact: true })).toBeFocused();
      const plain = await look();
      expect(focused[0] !== plain[0] || !/^(|rgba\(.*, 0\))$/.test(focused[1])).toBe(true);
    });

    test.describe(() => {
      test.use({ javaScriptEnabled: false });
      test("shows no section without JavaScript", async ({ page }) => {
        await serve(page, template, { env: { OTHER_DOMAINS: LIST } });
        await page.goto(URL_ES);

        await expect(page.locator("#others")).toBeHidden();
      });
    });

    test("uses a local config.js and treats its values as text", async ({ page }) => {
      const warnings = [];
      page.on("console", (message) => message.type() === "warning" && warnings.push(message.text()));
      const bad = '<img/src=x/onerror=alert(1)>.cl", "javascript:alert(1)", "https://ejemplo.cl/", "1.2.3.4", "xn--999999999.cl", "“ejemplo.cl”", "sinpunto';
      const localConfig = `window.LANDING_CONFIG = {\n  contactEmail: "${CONTACT}",\n  otherDomains: [\n    "${bad}", "example.com"\n  ]\n};`;
      await serve(page, template, { env: { CONTACT_EMAIL: "", WEB3FORMS_KEY: "" }, localConfig });
      await page.goto(URL_ES);

      expect(await names(page)).toEqual(["example.com"]);
      expect(warnings).toHaveLength(7);
      await expect(page.getByRole("button", { name: /^Enviar/ })).toBeVisible();
    });
  });
}

test("shows six domains of a long list, always the same, and none of the list goes unseen", async ({ page }) => {
  await serve(page, "classic", { env: { OTHER_DOMAINS: MANY.join(",") } });
  const seen = new Set();
  for (const [i, domain] of MANY.entries()) {
    await page.goto(`http://${domain}/`);
    const shown = await names(page);
    expect(shown).toEqual([...MANY, ...MANY].slice(i + 1, i + 7));
    await page.reload();
    expect(await names(page)).toEqual(shown);
    shown.forEach((name) => seen.add(name));
  }
  expect(seen.size).toBe(MANY.length);

  await page.goto("http://example.com/");
  expect(await names(page)).toEqual(MANY.slice(0, 6));
  await page.unrouteAll();
  await serve(page, "classic", { env: { OTHER_DOMAINS: MANY.map((name) => `www.${name} ${name}`).join(",") } });
  await page.goto(`http://${MANY[5]}/`);
  expect(await names(page)).toEqual([...MANY, ...MANY].slice(6, 12));
});

test("lists the others on a domain whose readable name has a symbol", async ({ page }) => {
  await serve(page, "classic", { env: { OTHER_DOMAINS: "xn--parallel-koa.cat, example.com" } });
  await page.goto("http://xn--parallel-koa.cat/");
  expect(await names(page)).toEqual(["example.com"]);

  await page.goto("http://example.com/");
  expect(await names(page)).toEqual(["paral·lel.cat"]);
});

test("leaves out what is not a domain name, with a warning", () => {
  const bad = ["https://ejemplo.cl/", "ejemplo.cl/ruta", "1.2.3.4", "sinpunto", "a..cl", "-a.cl", "a.cl-", "a@b.cl", '"><b>.cl', "$(id).cl", "a.c\\u0022", "C:\\casa.cl", "a\\033[31m.cl", "“ejemplo.cl”", "a.cl–b.cl", "a.cl✅"];
  const site = build({ CONTACT_EMAIL: CONTACT, OTHER_DOMAINS: `${bad.join(" ")}\r\nejemplo.cl;ñandú.cl,\texample.com` });

  expect(site.status).toBe(0);
  expect(parseConfig(site.configJs).otherDomains).toBe("ejemplo.cl ñandú.cl example.com");
  for (const name of bad) expect(site.stderr).toContain(`OTHER_DOMAINS has "${name}"`);
  expect(site.stderr.match(/Warning/g)).toHaveLength(bad.length);
});

for (const [what, value, on] of [
  ["a list", '"example.com"', true],
  ["a glob in the comment after it", '"example.com" // see templates/*/index.html', true],
  ["an array on several lines", '[\n    // "old.example",\n    "example.com"\n  ]', true],
  ["a template literal", "`example.com`", true],
  ["an empty first item", '["", "example.com"]', true],
  ["an empty text", '""', false],
  ["an empty text in single quotes", "''", false],
  ["an empty array", "[]", false],
]) {
  test(`${on ? "adds" : "does not add"} the section for a local config.js with ${what}`, () => {
    const site = build({}, { localConfig: `window.LANDING_CONFIG = {\n  contactEmail: "${CONTACT}",\n  otherDomains: ${value}\n};` });

    expect(site.html.includes('id="others"')).toBe(on);
  });
}

test("does not add the section for the example config.js", () => {
  const site = build({}, { localConfig: readFileSync(join(ROOT, "config.example.js"), "utf8") });

  expect(site.html).not.toContain('id="others"');
});
