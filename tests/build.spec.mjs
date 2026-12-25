import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { ROOT, TEMPLATES, build, parseConfig } from "./site.mjs";

const source = (name) => readFileSync(join(ROOT, "templates", name, "index.html"), "utf8");

for (const name of TEMPLATES) {
  test(`TEMPLATE=${name} publishes that template`, () => {
    const site = build({ TEMPLATE: name, CONTACT_EMAIL: "a@example.com" });

    expect(site.status).toBe(0);
    expect(site.html).toBe(source(name));
  });
}

test("defaults to classic and leaves every optional field empty", () => {
  const site = build({ CONTACT_EMAIL: "a@example.com" });

  expect(site.html).toBe(source("classic"));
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

test("rejects an unknown template and lists the available ones", () => {
  const site = build({ TEMPLATE: "nope", CONTACT_EMAIL: "a@example.com" });

  expect(site.status).toBe(1);
  expect(site.html).toBeNull();
  for (const name of TEMPLATES) expect(site.stderr).toContain(name);
});

test("uses the local config.js only when CONTACT_EMAIL is unset", () => {
  const localConfig = 'window.LANDING_CONFIG = { contactEmail: "local@example.com" };\n';

  expect(build({}, { localConfig }).configJs).toBe(localConfig);
  expect(parseConfig(build({ CONTACT_EMAIL: "a@example.com" }, { localConfig }).configJs).contactEmail).toBe("a@example.com");
});
