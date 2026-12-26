import { readFileSync } from "node:fs";
import { join } from "node:path";
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { CONTACT, ROOT, TEMPLATES, WEB3FORMS, serve } from "./site.mjs";

const URL_ES = "http://brisa.cl/";
const OFFER = { name: "Visitante Prueba", email: "visitor@example.com", amount: "750", message: "Para un café & té, ¿sí?" };
const REJECTED = { status: 200, json: { success: false, message: "Invalid access key" } };
const CONFIRMATION = { classic: "#formMsg.ok", letter: "#sent", sign: ".js-done", steps: "#sent" };
// letter draws ruled lines behind its message field with a gradient, which axe cannot measure.
const UNMEASURABLE = ["#f-msg"];
const SUBMIT = /^(Enviar (mi )?oferta|Send (my )?offer)$/;
const EM_DASH = /—|&mdash;|&#8212;|&#x2014;|\\u2014/i;

const FAILURES = [
  ["a 200 with success: false", REJECTED],
  ["a 500", { status: 500, contentType: "text/html", body: "<h1>Server error</h1>" }],
  ["a network failure", "abort"],
  ["a 200 from a Wi-Fi portal", { status: 200, contentType: "text/html", body: "<h1>Sign in</h1>" }],
  ["a 200 without success", { status: 200, json: {} }],
];

const languageButton = (page, code) => page.getByRole("button", { name: code === "en" ? /^(EN|In English|English)$/ : /^(ES|En español|Español)$/ });

async function sendOffer(page, offer = OFFER) {
  await page.locator("details.more:not([open]) > summary").evaluateAll((all) => all.forEach((el) => el.click()));
  await page.locator('[name="name"]').fill(offer.name);
  await page.locator('[name="email"]').fill(offer.email);
  await page.locator('[name="offer_usd"]').fill(offer.amount);
  await page.locator('[name="message"]').fill(offer.message);
  await page.getByRole("button", { name: SUBMIT }).click();
}

/** Visible mailto links as { to, body }, with the body decoded. */
async function visibleMailtos(page) {
  const hrefs = await page.locator('a[href^="mailto:"]:visible').evaluateAll((all) => all.map((a) => a.href));
  return hrefs.map((href) => {
    const url = new URL(href);
    return { to: decodeURIComponent(url.pathname), body: url.searchParams.get("body") ?? "" };
  });
}

/** Runs in the page: the request goes out and headers arrive, but the body only ends when the request is aborted. */
function stallResponseBodies() {
  const send = window.fetch;
  window.fetch = async (url, init) => {
    await send(url, { ...init, signal: undefined });
    const start = (body) => {
      const fail = () => body.error(init.signal.reason);
      if (init.signal.aborted) fail();
      else init.signal.addEventListener("abort", fail);
    };
    return new Response(new ReadableStream({ start }), { status: 200 });
  };
}

/** Whether the page paints light text on a dark ground. */
const looksDark = (page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
    canvas.fillStyle = "#fff";
    canvas.fillRect(0, 0, 1, 1);
    for (const el of [document.documentElement, document.body]) {
      canvas.fillStyle = getComputedStyle(el).backgroundColor;
      canvas.fillRect(0, 0, 1, 1);
    }
    const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data;
    return r + g + b < 384;
  });

async function expectAccessible(page) {
  // Without ignorePseudo, axe skips the contrast of any text near a decorative ::before or ::after.
  const checks = { "color-contrast": { options: { ignorePseudo: true } } };
  const { violations, incomplete } = await new AxeBuilder({ page }).options({ checks }).analyze();
  const serious = violations.filter((v) => ["serious", "critical"].includes(v.impact));
  const unmeasured = incomplete
    .filter((v) => v.id === "color-contrast")
    .map((v) => ({ ...v, nodes: v.nodes.filter((n) => !UNMEASURABLE.includes(String(n.target))) }));
  expect([...serious, ...unmeasured].flatMap((v) => v.nodes.map((n) => `${v.id} ${n.target}: ${n.failureSummary}`))).toEqual([]);
}

for (const template of TEMPLATES) {
  test.describe(template, () => {
    for (const [url, domain] of [
      ["http://brisa.cl/", "brisa.cl"],
      ["http://www.brisa.cl/", "brisa.cl"],
      ["http://a.b.brisa.com/", "brisa.com"],
      ["http://tienda.brisa.co.uk/", "brisa.co.uk"],
      ["http://xn--and-6ma2c.cl/", "ñandú.cl"],
      ["http://www.xn--and-6ma2c.cl/", "ñandú.cl"],
      ["http://localhost/?domain=www.xn--and-6ma2c.cl", "ñandú.cl"],
      ["http://localhost/", "tudominio.cl"],
    ]) {
      test(`shows ${domain} on ${url}`, async ({ page }) => {
        const seen = await serve(page, template);
        await page.goto(url);

        await expect(page).toHaveTitle(new RegExp(`(^|\\s)${domain.replace(".", "\\.")}(\\s|$)`));
        await expect(page.getByRole("heading", { level: 1 })).toContainText(domain);
        await sendOffer(page);
        await expect(page.locator(CONFIRMATION[template])).toBeVisible();
        expect(seen.offers[0]).toMatch(new RegExp(`name="domain"\\s+${domain}\\s`));
      });
    }

    for (const [locale, own, other] of [["es-CL", "es", "en"], ["en-US", "en", "es"], ["fr-FR", "en", "es"]]) {
      test.describe(() => {
        test.use({ locale });
        test(`opens in ${own} for ${locale} and remembers a switch to ${other}`, async ({ page }) => {
          const submit = { es: /^Enviar/, en: /^Send/ };
          await serve(page, template);
          await page.goto(URL_ES);

          await expect(page.locator("html")).toHaveAttribute("lang", own);
          await expect(page.getByRole("button", { name: submit[own] })).toBeVisible();
          await languageButton(page, other).click();
          await page.reload();
          await expect(page.locator("html")).toHaveAttribute("lang", other);
          await expect(page.getByRole("button", { name: submit[other] })).toBeVisible();
          expect(await page.evaluate(() => localStorage.getItem("landing_lang"))).toBe(other);
        });
      });
    }

    for (const colorScheme of ["light", "dark"]) {
      test.describe(() => {
        test.use({ colorScheme });
        test(`follows a ${colorScheme} system and remembers the opposite theme`, async ({ page }) => {
          const dark = colorScheme === "dark";
          await serve(page, template);
          await page.goto(URL_ES);

          expect(await looksDark(page)).toBe(dark);
          await page.locator("#themeBtn").click();
          await page.reload();
          expect(await looksDark(page)).toBe(!dark);
          expect(await page.evaluate(() => localStorage.getItem("landing_theme"))).toBe(dark ? "light" : "dark");
        });

        test(`has no serious axe violations in ${colorScheme}: page and sent offer`, async ({ page }) => {
          await serve(page, template);
          await page.goto(URL_ES);

          await expectAccessible(page);
          await sendOffer(page);
          await expect(page.locator(CONFIRMATION[template])).toBeVisible();
          await expectAccessible(page);
        });

        test(`has no serious axe violations in ${colorScheme}: invalid and failed offer`, async ({ page }) => {
          await serve(page, template, { web3forms: { status: 500, json: {} } });
          await page.goto(URL_ES);

          await page.getByRole("button", { name: SUBMIT }).click();
          await expectAccessible(page);
          const failed = page.waitForEvent("requestfinished", (r) => r.url() === WEB3FORMS);
          await sendOffer(page);
          await failed;
          await expect(page.getByRole("button", { name: SUBMIT })).toBeEnabled();
          await expect(page.locator(CONFIRMATION[template])).toBeHidden();
          await expectAccessible(page);
        });
      });
    }

    test("makes no external requests on load", async ({ page }) => {
      const seen = await serve(page, template);
      await page.goto(URL_ES, { waitUntil: "networkidle" });

      expect(seen).toEqual({ external: [], offers: [] });
      await expect(page.locator('link[rel~="preconnect"], link[rel~="dns-prefetch"], iframe')).toHaveCount(0);
      for (const { to } of await visibleMailtos(page)) expect(to).toBe(CONTACT);
    });

    test("confirms an accepted offer and sends every field", async ({ page }) => {
      const seen = await serve(page, template);
      await page.goto(URL_ES);
      await sendOffer(page);

      await expect(page.locator(CONFIRMATION[template])).toBeVisible();
      expect(seen.offers).toHaveLength(1);
      for (const value of [...Object.values(OFFER), "test-key", "brisa.cl"]) expect(seen.offers[0]).toContain(value);
    });

    for (const [what, web3forms] of FAILURES) {
      test(`keeps the offer after ${what}`, async ({ page }) => {
        await serve(page, template, { web3forms });
        await page.goto(URL_ES);
        await sendOffer(page);

        await expect
          .poll(() => visibleMailtos(page), { message: "a visible mailto carries the offer" })
          .toContainEqual({ to: CONTACT, body: expect.stringMatching(/750[^]*Para un café & té, ¿sí\?/) });
        await expect(page.locator(CONFIRMATION[template])).toBeHidden();
        await expect(page.locator('[name="offer_usd"]')).toHaveValue(OFFER.amount);
        await expect(page.locator('[name="message"]')).toHaveValue(OFFER.message);
      });
    }

    for (const stall of ["reply", "body"]) test(`stops waiting for a ${stall} that never ends and does not claim the offer was not sent`, async ({ page }) => {
      await page.clock.install();
      const seen = await serve(page, template, { web3forms: stall === "reply" ? "hang" : undefined });
      if (stall === "body") await page.addInitScript(stallResponseBodies);
      await page.goto(URL_ES);
      await sendOffer(page);
      await expect.poll(() => seen.offers.length).toBe(1);
      await page.clock.runFor(14_000);
      await expect(page.getByRole("button", { name: /^Enviando/ })).toBeVisible();
      await page.locator('[name="message"]').fill("Editado mientras se enviaba");
      await page.clock.runFor(2_000);

      await expect(page.getByRole("button", { name: SUBMIT })).toBeEnabled();
      await expect(page.locator("main")).toContainText(/no sé si tu oferta me llegó|puede no haber llegado/i);
      await expect(page.locator("main")).not.toContainText(/no (se )?pud[eo]|no alcanzó/i);
      expect(await visibleMailtos(page)).toContainEqual({ to: CONTACT, body: expect.stringContaining("750") });
      await expectAccessible(page);
      await languageButton(page, "en").click();
      await expect(page.locator("main")).toContainText(/may not have arrived|can’t tell whether your offer reached me/i);
      expect(await page.locator("main").innerText()).not.toMatch(/oferta/i);
      expect(await visibleMailtos(page)).toContainEqual({ to: CONTACT, body: expect.stringMatching(/^(Hi|Hello)\b[^]*\b750\b[^]*Editado mientras/) });
    });

    test("sends the offer by email when config.js does not load", async ({ page }) => {
      const seen = await serve(page, template, { configJs: "abort" });
      await page.goto(URL_ES);
      await sendOffer(page);

      await expect.poll(() => visibleMailtos(page)).toContainEqual({ to: CONTACT, body: expect.stringContaining("750") });
      for (const { to } of await visibleMailtos(page)) expect(to).toBe(CONTACT);
      expect(seen.offers).toEqual([]);
    });

    for (const WEB3FORMS_KEY of ["", "YOUR_ACCESS_KEY"]) {
      test(`does not call Web3Forms with the access key "${WEB3FORMS_KEY}"`, async ({ page }) => {
        const seen = await serve(page, template, { env: { WEB3FORMS_KEY } });
        await page.goto(URL_ES);
        await sendOffer(page);

        await expect.poll(() => visibleMailtos(page)).toContainEqual({ to: CONTACT, body: expect.stringContaining("750") });
        expect(seen.offers).toEqual([]);
      });
    }

    for (const CONTACT_EMAIL of ["", "tu-correo@ejemplo.com"]) {
      test(`shows errors and no address when the contact email is "${CONTACT_EMAIL}"`, async ({ page }) => {
        const crashes = [];
        page.on("pageerror", (error) => crashes.push(error.message));
        await serve(page, template, { env: { CONTACT_EMAIL }, web3forms: REJECTED });
        await page.goto(URL_ES);
        await sendOffer(page);

        await expect(page.locator("main")).toContainText("Vuelve a intentarlo más tarde.");
        await languageButton(page, "en").click();
        await page.locator('[name="offer_usd"]').fill("900");
        await expect(page.locator("main")).toContainText("Please try again later.");
        await expect(page.locator('a[href^="mailto:"]:visible')).toHaveCount(0);
        expect(await page.locator("body").innerText()).not.toMatch(/tu-correo|(email me at|directly at|or email)\s*[.;,]/i);
        await expectAccessible(page);
        expect(crashes).toEqual([]);
      });
    }

    test("updates the drafted email when the offer changes after a failure", async ({ page }) => {
      await serve(page, template, { web3forms: REJECTED });
      await page.goto(URL_ES);
      await sendOffer(page);
      await expect.poll(() => visibleMailtos(page)).toContainEqual({ to: CONTACT, body: expect.stringContaining("750") });
      await page.locator('[name="offer_usd"]').fill("900");
      await page.locator('[name="message"]').fill("Ahora con mensaje nuevo");

      const drafts = (await visibleMailtos(page)).map(({ body }) => body);
      expect(drafts).toContainEqual(expect.stringMatching(/900[^]*Ahora con mensaje nuevo/));
      expect(drafts.join()).not.toContain("750");
    });

    test("shortens a long message in the drafted email and says so", async ({ page }) => {
      await serve(page, template, { web3forms: REJECTED });
      await page.goto(URL_ES);
      const longest = await page.locator('[name="name"]').getAttribute("maxlength");
      await sendOffer(page, { ...OFFER, name: "ñ".repeat(Number(longest)), message: "Ñandú 🦤 ".repeat(400) });
      await expect(page.getByRole("button", { name: SUBMIT })).toBeEnabled();

      const hrefs = await page.locator('a[href^="mailto:"]:visible').evaluateAll((all) => all.map((a) => a.getAttribute("href")));
      const draft = hrefs.find((href) => href.includes("750"));
      expect(draft.length).toBeLessThanOrEqual(2000);
      expect(draft.length).toBeGreaterThan(1900);
      expect(decodeURIComponent(draft)).toMatch(/750[^]*Ñandú 🦤[^]*pega aquí el resto/);
    });

    test("tells a visitor whose browser fills the hidden field that the offer was not sent", async ({ page }) => {
      const seen = await serve(page, template);
      await page.goto(URL_ES);
      await page.locator('[name="botcheck"]').evaluate((el) => { el.value = "autofilled"; });
      await sendOffer(page);

      await expect.poll(() => visibleMailtos(page)).toContainEqual({ to: CONTACT, body: expect.stringContaining("750") });
      await expect(page.locator(CONFIRMATION[template])).toBeHidden();
      expect(seen.offers).toEqual([]);
      await page.getByRole("button", { name: SUBMIT }).click();
      await expect(page.locator(CONFIRMATION[template])).toBeVisible();
      expect(seen.offers).toHaveLength(1);
    });

    test("translates the confirmation with the page", async ({ page }) => {
      await serve(page, template);
      await page.goto(URL_ES);
      await sendOffer(page);
      const confirmation = page.locator(CONFIRMATION[template]);
      await expect(confirmation).toContainText(/oferta|respondo/);
      await languageButton(page, "en").click();

      await expect(confirmation).toContainText(/I’ll|reply/);
      await expect(confirmation).not.toContainText(/oferta|respondo/);
    });

    for (const [how, context, options] of [
      ["without JavaScript", { javaScriptEnabled: false }, {}],
      ["when inline scripts are blocked", {}, { csp: "script-src 'self'" }],
    ]) {
      test.describe(() => {
        test.use(context);
        test(`offers a contact and no form ${how}`, async ({ page }) => {
          await serve(page, template, options);
          await page.goto(URL_ES);

          await expect(page.locator("form")).toBeHidden();
          await expect(page.locator("form")).toHaveAttribute("method", "post");
          await expect(page.locator(`a[href="mailto:${CONTACT}"]:visible`)).toHaveCount(2);
          await expect(page.getByText("tu-correo@ejemplo.com").filter({ visible: true })).toHaveCount(0);
          await expect(page.locator('a[href="#"]:visible')).toHaveCount(0);
          await expect(page.locator("button:visible")).toHaveCount(0);
          if (options.csp) await expectAccessible(page);
        });
      });
    }

    test("reads anonymously and promises no date without the optional fields", async ({ page }) => {
      for (const REPLY_BUSINESS_DAYS of ["", "0"]) {
        await serve(page, template, { env: { REPLY_BUSINESS_DAYS } });
        await page.goto(URL_ES);
        for (const code of ["es", "en"]) {
          if ((await page.locator("html").getAttribute("lang")) !== code) await languageButton(page, code).click();
          const text = await page.locator("body").innerText();
          expect(text).not.toMatch(/undefined|null|NaN|\bSoy\b|\bI’m\s*[,.]/);
          expect(text).not.toMatch(/\d+\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)/i);
          expect(text).not.toMatch(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d/);
          expect(text).not.toMatch(/(un|dos|\d+) días? hábil|(one|two|\d+) business day/i);
        }
        await page.unrouteAll();
      }
    });

    test("names the owner and skips weekends and Chilean holidays in the reply promise", async ({ page }) => {
      await page.clock.setFixedTime(new Date("2026-12-24T15:00:00Z"));
      await serve(page, template, { env: { OWNER_NAME: "Ana", REPLY_BUSINESS_DAYS: "2" } });
      await page.goto(URL_ES);

      await expect(page.locator("body")).toContainText(/Soy Ana/);
      await expect(page.locator("body")).toContainText(template === "sign" ? /en dos días hábiles/ : /martes\s29\sde\sdiciembre/);
      await languageButton(page, "en").click();
      await expect(page.locator("body")).toContainText(/I’m Ana/);
      await expect(page.locator("body")).toContainText(template === "sign" ? /within two business days/ : /Tuesday, December\s29/);
    });

    if (template !== "sign") {
      test("counts the reply date from the owner's time zone", async ({ page }) => {
        await page.clock.setFixedTime(new Date("2026-11-11T01:00:00Z"));
        await serve(page, template, { env: { REPLY_BUSINESS_DAYS: "1", OWNER_TIME_ZONE: "America/Santiago" } });
        await page.goto(URL_ES);

        await expect(page.locator("body")).toContainText(/miércoles\s11\sde\snoviembre/);
      });
    }

    for (const [host, registry] of [
      ["xn--and-6ma2c.cl", "https://www.nic.cl/registry/Whois.do?d=%C3%B1and%C3%BA.cl"],
      ["brisa.com", "https://lookup.icann.org/es"],
      ["brisa.io", "https://www.iana.org/domains/root/db/io.html"],
    ]) {
      test(`links the ownership proof and Escrow.com for ${host}`, async ({ page }) => {
        await serve(page, template);
        await page.goto(`http://${host}/`);

        for (const href of [registry, `https://dns.google/query?name=${host}&rr_type=TXT`, "https://www.escrow.com/domains/how-it-works"]) {
          await expect(page.locator(`a[href="${href}"]`).first()).toBeVisible();
        }
      });
    }

    test("never uses the em dash", () => {
      expect(readFileSync(join(ROOT, "templates", template, "index.html"), "utf8")).not.toMatch(EM_DASH);
    });
  });
}

for (const [locale, body] of [
  ["es-CL", "Hola Ana,\n\nMe interesa el dominio brisa.cl.\nMi oferta (USD): 750\n\nPara un café & té, ¿sí?\n\nGracias.\nVisitante Prueba\nvisitor@example.com"],
  ["en-US", "Hi Ana,\n\nI'm interested in the domain brisa.cl.\nMy offer (USD): 750\n\nPara un café & té, ¿sí?\n\nThanks.\nVisitante Prueba\nvisitor@example.com"],
]) {
  test.describe(() => {
    test.use({ locale });
    test(`classic drafts the whole offer in the fallback email (${locale})`, async ({ page }) => {
      await serve(page, "classic", { web3forms: REJECTED, env: { OWNER_NAME: "Ana" } });
      await page.goto(URL_ES);
      await sendOffer(page);
      await expect(page.locator("#formMsg.err")).toBeVisible();

      expect(await visibleMailtos(page)).toContainEqual({ to: CONTACT, body });
    });
  });
}

test("classic keeps the error in step with the language and the edited offer", async ({ page }) => {
  await serve(page, "classic", { web3forms: REJECTED });
  await page.goto(URL_ES);
  await sendOffer(page);
  await expect(page.locator("#formMsg.err")).toContainText("No se pudo enviar");

  await languageButton(page, "en").click();
  await page.locator('[name="offer_usd"]').fill("900");
  await expect(page.locator("#formMsg.err")).toContainText("Couldn't send");
  await expect(page.locator("#formMsg a")).toHaveAttribute("href", /My%20offer%20\(USD\)%3A%20900/);
});

test("letter keeps the amount and the promised date right when the language changes after sending", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-09T15:00:00Z"));
  await serve(page, "letter", { env: { REPLY_BUSINESS_DAYS: "2" } });
  await page.goto(URL_ES);
  await sendOffer(page, { ...OFFER, amount: "1500" });
  await expect(page.locator("#sent")).toContainText(/1\.500.*miércoles\s11/);
  await page.clock.setFixedTime(new Date("2026-11-10T15:00:00Z"));
  await languageButton(page, "en").click();

  await expect(page.locator("#sent")).toContainText(/1,500.*Wednesday, November\s11/);
});

test("letter numbers its postscripts from the first one shown", async ({ page }) => {
  await serve(page, "letter", { env: { CONTACT_EMAIL: "" } });
  await page.goto(URL_ES);
  await expect(page.locator(".js-proof")).toHaveText(/^P\.\sD\.:/);
  await languageButton(page, "en").click();

  await expect(page.locator(".js-proof")).toHaveText(/^P\.S\. /);
});

test("classic promises a current date to a second offer sent the next day", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-09T15:00:00Z"));
  await serve(page, "classic", { env: { REPLY_BUSINESS_DAYS: "2" } });
  await page.goto(URL_ES);
  await sendOffer(page);
  await expect(page.locator("#formMsg.ok")).toContainText(/miércoles\s11/);
  await page.clock.setFixedTime(new Date("2026-11-10T15:00:00Z"));
  await sendOffer(page);

  await expect(page.locator("#formMsg.ok")).toContainText(/jueves\s12/);
});

test("classic keeps the promised date on screen when the visitor returns to the tab the next day", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-09T15:00:00Z"));
  await serve(page, "classic", { env: { REPLY_BUSINESS_DAYS: "2" } });
  await page.goto(URL_ES);
  await sendOffer(page);
  await expect(page.locator("#formMsg.ok")).toContainText(/miércoles\s11/);
  await page.clock.setFixedTime(new Date("2026-11-10T15:00:00Z"));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

  await expect(page.locator("#formMsg.ok")).toContainText(/miércoles\s11/);
});
