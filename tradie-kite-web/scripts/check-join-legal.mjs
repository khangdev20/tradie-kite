// ADR-0167. Run against a local production build using the same Playwright setup as check-web-ux.mjs.
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = new URL(process.env.WEB_TEST_ORIGIN || "http://127.0.0.1:3000").origin;
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
let browser;
before(async () => {
  browser = await playwright[process.env.BROWSER || "chromium"].launch({ executablePath: process.env.BROWSER_PATH });
});
after(async () => browser?.close());

const version = "2026-12-31";
const documents = { terms: "terms-and-conditions", privacy: "privacy-policy", community: "community-standards" };
const clean = (text) => text.replace(/\s+/g, " ").trim();

function luminance(rgb) {
  const [r, g, b] = rgb.match(/\d+/g).map((value) => {
    const c = Number(value) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

async function checkContrast(article) {
  const { dark, background, colours } = await article.evaluate((element) => {
    const surface = element.closest("dialog,main");
    const text = surface.querySelectorAll("h1,h2,h3,p,li,blockquote,strong,em,a,button");
    return {
      dark: matchMedia("(prefers-color-scheme: dark)").matches,
      background: getComputedStyle(surface).backgroundColor,
      colours: [...new Set(Array.from(text, (node) => getComputedStyle(node).color))],
    };
  });
  assert.equal(luminance(background) < 0.5, dark);
  for (const colour of colours) {
    const [low, high] = [colour, background].map(luminance).sort((a, b) => a - b);
    assert.ok((high + 0.05) / (low + 0.05) >= 4.5, `${colour} on ${background}`);
  }
}

async function checkArticle(article, key) {
  const file = new URL(`../../docs/legal/${documents[key]}.md`, import.meta.url);
  const markdown = readFileSync(file, "utf8");
  const expected = markdown.replace(/^(?:---|#{1,2} |[->] )/gm, "").replace(/\*\*|_/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  await article.waitFor();
  const actual = (await article.locator("h1,h2,h3,p,li,blockquote").allTextContents()).join(" ");
  assert.equal(clean(actual.replace(" (opens in a new tab)", "")), clean(expected));
  assert.ok(actual.includes(`Version: ${key === "community" ? "2026-11-29" : version}`));
  assert.equal(await article.locator("li").count(), markdown.match(/^- /gm).length);
  await checkContrast(article);
  const fits = await article.evaluate((element) => {
    const surface = element.closest("dialog,main");
    return getComputedStyle(element).fontSize === "32px" && surface.scrollWidth <= surface.clientWidth;
  });
  assert.ok(fits, `${key} must fit at 200% text size`);
}

async function staticPages(t, colorScheme) {
  const page = await browser.newPage({ javaScriptEnabled: false, colorScheme, viewport: { width: 320, height: 640 } });
  t.after(() => page.close());
  await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  for (const key of Object.keys(documents)) {
    assert.equal((await page.goto(`${origin}/legal/${key}`)).status(), 200);
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    const nav = page.getByRole("navigation", { name: "Legal navigation" });
    assert.equal(await nav.locator('a[href="/"]').count(), 1);
    assert.equal(await nav.locator(`a[href="/legal/${key}"][aria-current="page"]`).count(), 1);
    assert(
      await nav.locator("a").evaluateAll((els) => els.every((el) => el.getBoundingClientRect().height >= 44)),
      `${key} legal nav links must be at least 44px tall`,
    );
    assert.equal(await page.locator("main article h1").count(), 1);
    await checkArticle(page.locator("main article"), key);
  }
  assert.equal((await page.goto(origin + "/legal/disclaimer")).status(), 404);
}

async function consentFlow(t, colorScheme) {
  const page = await browser.newPage({ colorScheme, viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  const posts = [];
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "GET,POST,OPTIONS",
  };
  // Mock the verified mobile and Core. Only local page reads can leave the browser.
  await page.route("**/*", (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const send = (json, status = 200) => route.fulfill({ status, headers, json });
    if (req.method() === "OPTIONS") return route.fulfill({ headers, status: 204 });
    if (url.pathname === "/api/v1/onboarding/status") {
      return send({ data: { onboarding_status: "PENDING", tradie: { first_name: "Sam", last_name: "Example" } } });
    }
    if (url.pathname === "/api/auth/get-session") {
      return send({ user: { phoneNumberVerified: true, phoneNumber: "+61491570006" } });
    }
    if (url.pathname === "/api/v1/onboarding/abn/validate") return send({ data: { valid: true, active: true } });
    if (url.pathname === "/api/v1/onboarding/profile") {
      posts.push(req.postDataJSON().legal_consent);
      return send({ error: { code: "PRIVACY_VERSION_MISMATCH" } }, 400);
    }
    return url.origin === origin && req.method() === "GET" ? route.continue() : route.abort();
  });

  await page.goto(origin + "/join?intent=solo");
  await page.getByLabel("Email").fill("sam@example.test");
  const submit = page.getByRole("button", { name: "Continue", exact: true });
  await submit.click();
  await page.getByRole("radio", { name: "Plumber" }).click();
  const business = page.locator('[name="organization"]');
  await business.fill("Example Plumbing");
  await page.locator('[name="abn"]').fill("51824753556");
  await page.getByRole("radio", { name: "Yes" }).click();
  const consent = page.getByRole("checkbox", { name: /I agree/ });
  const dialog = page.getByRole("dialog");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.waitForFunction(() => getComputedStyle(document.documentElement).fontSize === "32px");
  for (const key of ["terms", "privacy"]) {
    const link = page.locator(`form > div a[href="/legal/${key}"][aria-haspopup]`);
    await link.press("Enter");
    await checkArticle(dialog.locator("article"), key);
    if (key === "terms") {
      await dialog.getByRole("link", { name: "Community Standards" }).click();
      await checkArticle(dialog.locator("article"), "community");
      await page.keyboard.press("Escape");
    } else {
      await page.goBack();
    }
    await dialog.waitFor({ state: "hidden" });
    assert.equal(page.url(), origin + "/join?intent=solo");
    assert.ok(await link.evaluate((el) => document.activeElement === el));
    assert.equal(await business.inputValue(), "Example Plumbing");
    assert.equal(await consent.isChecked(), false);
  }
  await submit.click();
  await page.locator("#join-consent-error").waitFor();
  assert.equal(posts.length, 0);
  await consent.check();
  await submit.click();
  await page.getByText(/Reload the page to review/).waitFor();
  assert.equal(await consent.isChecked(), false);
  assert.equal(posts.length, 1);
  const { accepted_at, ...versions } = posts[0];
  assert.ok(Number.isFinite(Date.parse(accepted_at)));
  assert.deepEqual(versions, { terms_version: version, privacy_version: version, disclaimer_version: version });
}

for (const scheme of ["light", "dark"]) {
  test(`Shared notices render every clause without JavaScript in ${scheme} mode`, (t) => staticPages(t, scheme));
  test(`Join keeps form state and requires explicit, current consent in ${scheme} mode`, (t) => consentFlow(t, scheme));
}
