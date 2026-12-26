import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ROOT, TEMPLATES, build, parseConfig } from "./site.mjs";

const PLACEHOLDER = "tu-correo@ejemplo.com";
/** The template as build.sh must publish it: the contact email in place of the placeholder and nothing else changed. */
const published = (name, email) =>
  readFileSync(join(ROOT, "templates", name, "index.html"), "utf8").replaceAll(PLACEHOLDER, email);

for (const name of TEMPLATES) {
  test(`TEMPLATE=${name} publishes that template`, () => {
    const site = build({ TEMPLATE: name, CONTACT_EMAIL: "a@example.com" });

    expect(site.status).toBe(0);
    expect(site.html).toBe(published(name, "a@example.com"));
    expect(site.html).toContain('<a href="mailto:a@example.com">');
    expect(site.html).toContain('contactEmail: "a@example.com",');
  });
}

test("defaults to classic and leaves every optional field empty", () => {
  const site = build({ CONTACT_EMAIL: "a@example.com" });

  expect(site.html).toBe(published("classic", "a@example.com"));
  expect(parseConfig(site.configJs)).toEqual({
    contactEmail: "a@example.com",
    web3formsKey: "",
    ownerName: "",
    replyBusinessDays: null,
    letterDate: "",
    signatureUrl: "",
    minOffer: null,
    ownerTimeZone: "America/Santiago",
  });
});

test("passes every build variable to config.js", () => {
  const site = build({
    CONTACT_EMAIL: "a@example.com",
    WEB3FORMS_KEY: "test-key",
    OWNER_NAME: "Ana",
    REPLY_BUSINESS_DAYS: " 2 ",
    LETTER_DATE: "2026-11-12",
    SIGNATURE_URL: "https://example.com/s.png",
    MIN_OFFER: "300",
    OWNER_TIME_ZONE: "Europe/Madrid",
  });

  expect(parseConfig(site.configJs)).toEqual({
    contactEmail: "a@example.com",
    web3formsKey: "test-key",
    ownerName: "Ana",
    replyBusinessDays: 2,
    letterDate: "2026-11-12",
    signatureUrl: "https://example.com/s.png",
    minOffer: 300,
    ownerTimeZone: "Europe/Madrid",
  });
});

test("quotes values that would break the generated JavaScript", () => {
  const site = build({ CONTACT_EMAIL: "a@example.com\r\n", OWNER_NAME: 'Ana "la \\ jefa"; alert(1)' });

  expect(parseConfig(site.configJs)).toMatchObject({
    contactEmail: "a@example.com",
    ownerName: 'Ana "la \\ jefa"; alert(1)',
  });
});

test("ignores a number that is not whole, with a warning", () => {
  const site = build({ CONTACT_EMAIL: "a@example.com", REPLY_BUSINESS_DAYS: "two", MIN_OFFER: "-5" });

  expect(site.status).toBe(0);
  expect(parseConfig(site.configJs)).toMatchObject({ replyBusinessDays: null, minOffer: null });
  expect(site.stderr).toContain('REPLY_BUSINESS_DAYS="two"');
  expect(site.stderr).toContain('MIN_OFFER="-5"');
});

test("escapes the contact email in the page", () => {
  const email = 'a&b|c\\d"</script>@example.com';
  const site = build({ CONTACT_EMAIL: email });

  expect(site.html).toContain('<a href="mailto:a&amp;b|c\\d&quot;&lt;/script&gt;@example.com">');
  const literal = site.html.match(/contactEmail: (".*"),\n/)[1];
  expect(literal).not.toContain("<");
  expect(JSON.parse(literal)).toBe(email);
});

for (const [style, localConfig] of [
  ["on one line", 'window.LANDING_CONFIG = { contactEmail: "local@example.com" };'],
  ["with single quotes", "window.LANDING_CONFIG = {\n  ownerName: 'Ana', contactEmail: 'local@example.com',\n};"],
  ["with old addresses in comments", '/* contactEmail: "a@old.example" */\n/*\n contactEmail: "b@old.example"\n*/\nwindow.LANDING_CONFIG = {\n  contactEmail: "local@example.com", // was contactEmail: "c@old.example"\n};'],
  ["with a glob in a comment", 'window.LANDING_CONFIG = {\n  // see templates/*/index.html\n  contactEmail: "local@example.com"\n};'],
  ["with a glob in a comment after a value", 'window.LANDING_CONFIG = {\n  ownerName: "", // see templates/*/index.html\n  contactEmail: "local@example.com"\n};'],
  ["between two block comments", 'window.LANDING_CONFIG = { /** mine */ contactEmail: "local@example.com", /* unset */ ownerName: "" };'],
  ["with a quoted key", 'window.LANDING_CONFIG = {\n  // contactEmail: "old@example.com",\n  "contactEmail" : "local@example.com"\n};'],
]) {
  test(`reads the contact email from a config.js ${style}`, () => {
    const site = build({}, { localConfig });

    expect(site.html).toBe(published("classic", "local@example.com"));
    expect(site.stderr).toBe("");
  });
}

for (const template of TEMPLATES) {
  test(`warns and shows no address when ${template} is left without a contact email`, () => {
    for (const [CONTACT_EMAIL, localConfig] of [["", undefined], ["", "window.LANDING_CONFIG = {};"], ["not an email", undefined], [PLACEHOLDER.toUpperCase(), undefined]]) {
      const site = build({ TEMPLATE: template, CONTACT_EMAIL }, { localConfig });

      expect(site.status).toBe(0);
      expect(site.stderr).toContain("Warning: no contact email");
      expect(site.html).not.toContain(`mailto:${PLACEHOLDER}`);
      expect(site.html).toContain("activa JavaScript y recarga la página.</p>");
      expect(site.html).toContain("turn on JavaScript and reload the page.</p>");
    }
  });
}

test("rejects an unknown template and lists the available ones", () => {
  const site = build({ TEMPLATE: "nope", CONTACT_EMAIL: "a@example.com" });

  expect(site.status).toBe(1);
  expect(site.html).toBeNull();
  for (const name of TEMPLATES) expect(site.stderr).toContain(name);
});

test("uses the local config.js only when CONTACT_EMAIL is unset", () => {
  const localConfig = 'window.LANDING_CONFIG = {\n  contactEmail: "local@example.com",\n};\n';

  const local = build({}, { localConfig });
  expect(local.configJs).toBe(localConfig);
  expect(local.html).toBe(published("classic", "local@example.com"));
  expect(parseConfig(build({ CONTACT_EMAIL: "a@example.com" }, { localConfig }).configJs).contactEmail).toBe("a@example.com");
});
