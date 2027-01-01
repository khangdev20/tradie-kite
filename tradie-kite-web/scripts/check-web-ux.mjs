// ADR-0132, ADR-0133, ADR-0135–0139, ADR-0158, ADR-0161, ADR-0162 and ADR-0164–0166. Run against local next start with external Playwright.
// WEB_TEST_ORIGIN=http://127.0.0.1:3000 BROWSER=chromium node --test scripts/check-web-ux.mjs
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";

const playwright = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const origin = new URL(process.env.WEB_TEST_ORIGIN || "http://127.0.0.1:3000").origin;
assert(["localhost", "127.0.0.1"].includes(new URL(origin).hostname));
let browser;
before(async () => {
  browser = await playwright[process.env.BROWSER || "chromium"].launch({
    executablePath: process.env.BROWSER_PATH,
  });
});
after(async () => browser?.close());

function focusNext(page) {
  // WebKit on macOS uses Option+Tab to include all controls in keyboard navigation.
  const allControls = process.platform === "darwin" && browser.browserType().name() === "webkit";
  return page.keyboard.press(allControls ? "Alt+Tab" : "Tab");
}

const people = ["Creek", "Fern", "Hill", "South"].map((name, idx) => ({
  id: `00000000-0000-4000-a000-00000000000${idx + 1}`,
  slug: name.toLowerCase(),
  firstName: name,
  lastName: "Example",
  businessName: `${name} Plumbing`,
  tradeType: "PLUMBER",
  serviceSuburbs: ["Paddington"],
  tradeSpecialties: [],
  acceptsRequests: true,
  location: null,
  avgRating: 0,
  totalReviews: 0,
  reviews: [],
  hourlyRateCents: null,
  hourlyRatePublic: false,
  calloutFeeCents: idx ? null : 0,
  reasonCodes: ["TRADE"],
  avatarUrl: null,
}));
const summary = "Replace the kitchen tap in unit 24";

async function session(t, width = 390, height = 844) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: true,
    reducedMotion: "reduce",
  });
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  const state = { people, requests: [], searches: [], fail: false };
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type,idempotency-key,x-customer-link",
  };
  // Only local page reads may reach a server. No account, map or request writes.
  await page.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const respond = (data, status = 200) => route.fulfill({ status, headers, json: { data } });
    if (req.method() === "OPTIONS") return route.fulfill({ headers, status: 204 });
    if (url.pathname.endsWith("/public/invoice") && state.invoice) return respond(state.invoice);
    if (url.pathname === "/public/tradies") {
      state.searches.push(url.searchParams);
      const offset = Number(url.searchParams.get("offset"));
      const limit = state.pageSize ?? 20;
      const list = state.people;
      const failure = state.failOffset === offset ? (state.failureStatus ?? 503) : null;
      if (state.hold) await state.hold;
      if (failure) return respond(null, failure);
      return respond({
        items: list.slice(offset, offset + limit),
        total: list.length,
        hasMore: offset + limit < list.length,
        offset,
        limit,
      });
    }
    if (url.pathname === "/public/tradies/match") {
      state.searches.push(req.postDataJSON());
      return state.fail ? respond(null, 503) : respond({ items: state.people, advanced: true });
    }
    if (url.pathname.endsWith("/requests")) {
      state.requests.push({ body: req.postDataJSON(), key: req.headers()["idempotency-key"] });
      return state.fail ? respond(null, 503) : respond({ reference: "TEST" });
    }
    if (url.pathname.startsWith("/public/profiles/")) {
      const person = state.people.find((row) => row.slug === url.pathname.split("/").at(-1));
      return person ? respond(person) : respond(null, 404);
    }
    if (url.origin === origin && req.method() === "GET") return route.continue();
    return route.abort();
  });
  return {
    page,
    state,
    button: (name) => page.getByRole("button", { name, exact: true }),
    link: (name) => page.getByRole("link", { name, exact: true }),
  };
}

test("customer invoice dates follow the issuer through daylight saving and payment", async (t) => {
  const { page, state, button } = await session(t);
  state.invoice = {
    number: "INV-7", issuer: "Sample Plumbing", currency: "AUD", timeZone: "Australia/Sydney",
    issuedAt: "2026-01-01T13:30:00Z", dueAt: "2026-01-08T13:30:00Z", status: "OVERDUE",
    totalCents: 11000, subtotalCents: 10000, gstCents: 1000, paidCents: 1000, canPay: false, items: [],
  };
  await page.goto(origin + "/invoice#" + "a".repeat(43));
  await page.getByText("Overdue · Due 9 Jan 2026", { exact: true }).waitFor();
  assert.match(await page.locator("article").innerText(), /Issued 2 Jan 2026/);
  Object.assign(state.invoice, { status: "PAID", paidAt: "2026-01-09T13:30:00Z", paidCents: 11000 });
  await button("Check payment status").click();
  await page.getByText("Paid on 10 Jan 2026", { exact: true }).waitFor();
  assert.doesNotMatch(await page.locator("article").innerText(), /Overdue/);
});

async function match({ page, button }) {
  await page.goto(origin + "/match");
  await page.locator("#intro-job").fill(summary);
  await button("Start Smart Match").click();
  await page.locator("#wizard-trade").selectOption("PLUMBER");
  await button("Continue").click();
  await page.locator("#wizard-suburb").fill("Paddington");
  await button("Continue").click();
  await button("Continue").click();
  await button("Show matches").click();
  await page.getByRole("heading", { name: "Your local matches" }).waitFor();
}

test("mobile dialog traps focus, the footer omits development links, and pricing fits", async (t) => {
  const { page, button } = await session(t, 320, 640);
  await page.goto(origin);
  const trigger = button("Open navigation menu");
  assert((await trigger.boundingBox()).width >= 44);
  await trigger.tap();
  const dialog = page.getByRole("dialog");
  assert.equal(await dialog.locator("nav a").count(), 8);
  assert((await dialog.locator("nav").boundingBox()).height >= 48);
  for (let i = 0; i < 26; i++) {
    await page.keyboard.press(i < 13 ? "Tab" : "Shift+Tab");
    assert(await dialog.evaluate((el) => el.contains(document.activeElement)));
  }
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert(await trigger.evaluate((el) => el === document.activeElement));
  assert.equal(await page.locator('footer a[href="/design"]').count(), 0);
  for (const legalHref of ["/legal/terms", "/legal/privacy", "/legal/community"]) {
    assert.equal(await page.locator(`footer a[href="${legalHref}"]`).count(), 1);
  }
  assert.ok(!(await page.locator("footer").textContent()).includes("Pty Ltd"));
  assert(
    await page
      .locator("footer a")
      .evaluateAll((els) => els.every((el) => el.getBoundingClientRect().height >= 44)),
  );
  await page.getByText("Compare all plan features").click();
  const table = page.locator("#pricing table");
  assert.equal(await table.locator('th[scope="col"]:visible').count(), 3);
  assert(await table.evaluate((el) => el.parentElement.scrollWidth <= el.parentElement.clientWidth));
});

test("unsupported trade never searches OTHER, a legacy label and browser Back preserve the selection", async (t) => {
  const { page, state, link } = await session(t);
  await page.goto(origin + "/find?trade=Landscaping");
  await page.getByRole("alert").filter({ hasText: "Choose another category" }).waitFor();
  assert.equal(state.searches.length, 0);
  await page.goto(origin + "/find?trade=Air%20conditioning");
  await link("View profile for Creek Plumbing").waitFor();
  assert.equal(state.searches.at(-1).get("trade"), "HVAC");
  await page.goto(origin + "/find?trade=Plumbing&suburb=Paddington&sort=rating");
  for (const person of people.slice(0, 3)) {
    await link(`View profile for ${person.businessName}`).click();
    const back = link("Back to Find a Tradie");
    await back.waitFor();
    if (person.slug === "fern") await page.goBack();
    else await back.click();
    await page.waitForFunction((slug) => document.activeElement.dataset.result === slug, person.slug);
    assert.equal(await page.locator("#find-trade").inputValue(), "Plumbing");
    assert.equal(await page.locator("#find-suburb").inputValue(), "Paddington");
    assert.equal(await page.locator("#find-sort").inputValue(), "rating");
  }
});

test("fresh matches discard a changed owner and a removed profile, then return focus to results", async (t) => {
  const s = await session(t);
  const { page, state, button, link } = s;
  await match(s);
  const boxes = page.getByRole("checkbox");
  for (let i = 0; i < 3; i++) await boxes.nth(i).check();
  assert(await boxes.nth(3).isDisabled());
  await button("Compare (3)").click();
  await link("View profile for Creek Plumbing").click();
  await link("Back to matches").waitFor();
  state.people = [{ ...people[0], id: "new-owner" }, people[2]];
  await link("Back to matches").click();
  await page.locator("h1:focus").waitFor();
  await page.getByText(/Some tradies are no longer/).waitFor();
  assert.equal(await page.locator("input:checked").count(), 1);
  assert(await boxes.last().isChecked());
  assert.equal(state.requests.length, 0);
  assert.equal(JSON.stringify(state.searches).includes(summary), false);
  assert.equal(
    await page.evaluate(
      (text) =>
        [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some((v) =>
          v.includes(text),
        ),
      summary,
    ),
    false,
  );
  await page.reload();
  assert.equal(await page.locator("#intro-job").inputValue(), "");
});

test("failed refresh keeps answers, editing starts a fresh comparison", async (t) => {
  const s = await session(t);
  const { page, state, button, link } = s;
  await match(s);
  await page.getByRole("checkbox").first().check();
  await link("View profile for Fern Plumbing").click();
  state.fail = true;
  await link("Back to matches").click();
  await page.getByText(/couldn’t load matches/).waitFor();
  state.fail = false;
  await button("Show matches").click();
  await button("Edit job preferences").click();
  assert.equal(await page.locator("textarea").inputValue(), summary);
  for (let i = 0; i < 3; i++) await button("Continue").click();
  await button("Show matches").click();
  await page.getByRole("checkbox").first().waitFor();
  assert.equal(await page.locator("input:checked").count(), 0);
});

test("one recipient, explicit consent and one idempotency key across retries", async (t) => {
  const s = await session(t);
  const { page, state, link, button } = s;
  await match(s);
  await link("Request a job with Creek Plumbing").click();
  assert.equal(await page.locator("textarea").inputValue(), summary);
  await page.locator('input[name="name"]').fill("First Example");
  await page.goBack();
  await link("Request a job with Fern Plumbing").click();
  const name = page.locator('input[name="name"]');
  assert.equal(await name.inputValue(), "");
  await name.fill("Sam Example");
  await page.locator('input[name="phone"]').fill("0491 570 006");
  await button("Review request").click();
  assert(await button("Send request").isDisabled());
  await page.getByRole("checkbox").check();
  await button("Edit details").click();
  assert.equal(await name.inputValue(), "Sam Example");
  await button("Review request").click();
  assert(await button("Send request").isDisabled());
  await page.getByRole("checkbox").check();
  state.fail = true;
  await button("Send request").evaluate((el) => {
    el.click();
    el.click();
  });
  await page.getByText(/couldn’t confirm delivery/).waitFor();
  assert.equal(state.requests.length, 1);
  state.fail = false;
  await button("Send request").click();
  await page.getByRole("heading", { name: "Request sent" }).waitFor();
  assert.equal(state.requests.length, 2);
  assert(state.requests[0].key);
  assert.deepEqual(state.requests[0], state.requests[1]);
  assert.equal(state.requests[0].body.profileId, people[1].id);
  assert.equal(state.requests[0].body.consent, true);
  await page.goBack();
  assert.equal(await page.locator("#intro-job").inputValue(), "");
});

test("cancel, direct entry and stale profile links cannot restore a recipient", async (t) => {
  const s = await session(t);
  const { page, link, state } = s;
  await match(s);
  await link("Request a job with Creek Plumbing").click();
  await link("Cancel request").click();
  await page.waitForURL("**/find");
  await page.goBack();
  assert.equal(await page.locator("textarea").inputValue(), "");
  await page.goto(origin + "/p/creek");
  assert.equal(await link("Back to Find a Tradie").getAttribute("href"), "/find");
  await page.goto(origin + "/p/creek?profile=" + people[1].id);
  await page.getByRole("heading", { name: "Profile not found" }).waitFor();
  state.people = [{ ...people[0], acceptsRequests: false }];
  await page.goto(origin + "/p/creek");
  await page.getByText(/currently unavailable/).waitFor();
  assert.equal(await link("Request a job").count(), 0);
  assert.equal(state.requests.length, 0);
});

test("rebuild the visited page, then skip the vanished card and announce the change", async (t) => {
  const { page, state, button, link } = await session(t);
  state.pageSize = 2;
  await page.goto(origin + "/find?trade=PLUMBER");
  await button("Load more tradies").click();
  const south = link("View profile for South Plumbing");
  await south.click();
  await link("Back to Find a Tradie").click();
  await page.waitForFunction(() => document.activeElement.dataset.result === "south");
  assert.deepEqual(
    state.searches.map((q) => q.get("offset")),
    ["0", "2", "0", "2"],
  );
  await south.click();
  await link("Back to Find a Tradie").waitFor();
  state.people = people.slice(0, 2);
  await page.goBack();
  await page.locator("h2:focus").waitFor();
  await page.getByText(/previous profile is no longer/).waitFor();
  assert.equal(await south.count(), 0);
});

test("Find keeps full filter labels and centres both arrows inside the native selects", async (t) => {
  const { page, button } = await session(t, 320, 640);
  await page.goto(origin + "/find?trade=HVAC");
  await button("Filters").click();
  await page.evaluate(() => document.fonts.ready);
  const filters = page.getByRole("region", { name: "Search and filter tradies" });
  for (const width of [320, 374, 390, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const fields = await filters.locator("select, input").evaluateAll((controls) => {
      const context = document.createElement("canvas").getContext("2d");
      return controls.map((field) => {
        const style = getComputedStyle(field);
        context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const room = field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
        const labels = field.options ? Array.from(field.options, (o) => o.label) : [field.placeholder];
        const box = field.getBoundingClientRect();
        const icon = field.parentElement.querySelector("svg").getBoundingClientRect();
        const x = icon.x + icon.width / 2;
        const y = icon.y + icon.height / 2;
        return {
          id: field.id,
          fits: labels.every((label) => context.measureText(label).width <= room),
          aligned: box.height >= 44 && Math.abs(y - box.y - box.height / 2) < 1,
          clickable: document.elementFromPoint(x, y) === field,
          inset: field.options ? box.right - icon.right : null,
        };
      });
    });
    assert.equal(fields.length, 3);
    for (const field of fields) {
      assert(field.fits && field.aligned && field.clickable, `${field.id} at ${width}px`);
    }
    const [trade, sort] = fields.filter((field) => field.inset !== null);
    assert(trade.inset >= 12 && trade.inset === sort.inset);
  }
});

test("late directory response cannot overwrite a new filter", async (t) => {
  const { page, state, link } = await session(t);
  const next = Promise.withResolvers();
  state.hold = next.promise;
  const oldRequest = page.waitForRequest((req) => req.url().includes("/public/tradies?trade=PLUMBER"));
  await page.goto(origin + "/find?trade=PLUMBER");
  await oldRequest;
  state.hold = null;
  state.people = [{ ...people[1], tradeType: "HVAC", businessName: "Fern Air" }];
  await page.locator("#find-trade").selectOption({ label: "Air conditioning" });
  await link("View profile for Fern Air").waitFor();
  next.resolve();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  assert.equal(await page.locator("article").count(), 1);
  assert.equal(await page.locator("#find-trade").inputValue(), "Air conditioning");
  assert(await link("View profile for Fern Air").isVisible());
});

test("Find keeps the same two cards on 503 and retries only the missing page once", async (t) => {
  const { page, state, button } = await session(t);
  state.pageSize = 2;
  state.failOffset = 2;
  await page.goto(origin + "/find?trade=PLUMBER&suburb=Paddington&sort=rating");
  const cards = page.locator("main article");
  const more = button("Load more tradies");
  const retry = button("Retry loading more");
  await more.waitFor();
  assert.equal(await cards.count(), 2);
  assert((await page.locator("#find-trade").boundingBox()).height >= 44);
  const first = await cards.first().elementHandle();
  await more.press("Enter");
  await retry.waitFor();
  assert.equal(await cards.count(), 2);
  assert(await first.evaluate((el) => el.isConnected));
  assert.equal(await page.locator("main [role=alert]").count(), 1);
  assert.equal(await button("Try again").count(), 0);
  assert.equal(await more.count(), 0);
  assert.equal(await retry.getAttribute("aria-describedby"), "more-error");
  assert(await retry.evaluate((el) => document.activeElement === el));
  const box = await retry.boundingBox();
  assert(box.height >= 44 && box.y + box.height + 4 <= page.viewportSize().height);

  const next = Promise.withResolvers();
  state.failOffset = null;
  state.hold = next.promise;
  await retry.evaluate((el) => {
    el.click();
    el.click();
  });
  const loading = button("Loading more tradies…");
  await loading.waitFor();
  assert(await loading.isDisabled());
  assert.equal(await cards.count(), 2);
  assert.equal(await page.locator("main [role=alert]").count(), 0);
  next.resolve();
  await page.waitForFunction(() => document.activeElement.dataset.result === "name:hill");
  assert.equal(await cards.count(), 4);
  assert.equal(await more.count(), 0);
  assert.equal(await retry.count(), 0);
  await page.getByRole("status").filter({ hasText: "2 more tradies loaded" }).waitFor();
  assert.deepEqual(
    state.searches.map((q) => q.get("offset")),
    ["0", "2", "2"],
  );
  for (const q of state.searches) {
    assert.equal(q.get("trade"), "PLUMBER");
    assert.equal(q.get("suburb"), "Paddington");
    assert.equal(q.get("sort"), "rating");
  }
});

test("Find waits for an explicit retry before restoring a profile on a failed second page", async (t) => {
  const { page, state, button, link } = await session(t);
  state.pageSize = 2;
  await page.goto(origin + "/find?trade=PLUMBER");
  await button("Load more tradies").click();
  await link("View profile for South Plumbing").click();
  await link("Back to Find a Tradie").waitFor();
  state.failOffset = 2;
  await link("Back to Find a Tradie").click();
  const retry = button("Retry loading more");
  await retry.waitFor();
  assert.equal(await page.locator("article").count(), 2);
  assert.equal(await page.getByText(/previous profile is no longer/).count(), 0);
  state.failOffset = null;
  await retry.press("Space");
  await page.waitForFunction(() => document.activeElement.dataset.result === "south");
  assert.deepEqual(
    state.searches.map((q) => q.get("offset")),
    ["0", "2", "0", "2", "2"],
  );
});

test("Find clears prior cards on a failed new search, even with an older append pending", async (t) => {
  const { page, state, button, link } = await session(t);
  state.pageSize = 2;
  await page.goto(origin + "/find?trade=PLUMBER");
  const next = Promise.withResolvers();
  await button("Load more tradies").waitFor();
  state.hold = next.promise;
  const old = page.waitForRequest((req) => req.url().includes("offset=2"));
  await button("Load more tradies").click();
  await old;
  state.hold = null;
  state.failOffset = 0;
  await page.locator("#find-trade").selectOption({ label: "Air conditioning" });
  await button("Try again").waitFor();
  next.resolve();
  assert.equal(await page.locator("article").count(), 0);
  assert.equal(await button("Retry loading more").count(), 0);
  assert.equal(await button("Load more tradies").count(), 0);
  state.failOffset = null;
  state.people = [{ ...people[1], tradeType: "HVAC", businessName: "Fern Air" }];
  await button("Try again").click();
  await link("View profile for Fern Air").waitFor();
  assert.equal(await page.locator("article").count(), 1);
  assert.equal(state.searches.at(-1).get("trade"), "HVAC");
});

test("Find handles overlapping and empty pages without duplicate links or lost focus", async (t) => {
  const { page, state, button } = await session(t);
  state.pageSize = 2;
  state.people = [people[0], people[1], people[1], people[2], people[3]];
  await page.goto(origin + "/find");
  await button("Load more tradies").click();
  await page.waitForFunction(() => document.activeElement.dataset.result === "name:hill");
  assert.equal(await page.locator("article").count(), 3);
  state.people = people.slice(0, 3);
  await button("Load more tradies").press("Enter");
  await page.locator('[role="status"]:focus').filter({ hasText: "No new tradies" }).waitFor();
  assert.equal(await button("Load more tradies").count(), 0);
});

test("a denied directory request does not expose cached cards or a second retry", async (t) => {
  const { page, state, button } = await session(t);
  state.pageSize = 2;
  state.failOffset = 2;
  state.failureStatus = 403;
  await page.goto(origin + "/find");
  await button("Load more tradies").click();
  await button("Try again").waitFor();
  assert.equal(await page.locator("article").count(), 0);
  assert.equal(await button("Retry loading more").count(), 0);
  assert.equal(await button("Load more tradies").count(), 0);
});

test("one Smart Match entry supports empty input, Enter, Back and trade shortcuts before searching", async (t) => {
  const { page, state, button, link } = await session(t, 320, 640);
  await page.goto(origin + "/match");
  const start = button("Start Smart Match");
  await start.waitFor();
  assert.equal(await start.count(), 1);
  assert.equal(await button("Find my matches").count(), 0);
  assert.equal(await link("Browse local tradies").getAttribute("href"), "/find");
  await start.tap();
  await page.locator("h1:focus").waitFor();
  assert.equal(await page.locator("#wizard-job").inputValue(), "");
  assert((await page.locator("#wizard-trade").boundingBox()).height >= 44);
  await button("Back").click();
  await page.locator("button[aria-describedby=match-steps]:focus").waitFor();
  const intro = page.locator("#intro-job");
  await intro.fill(summary);
  await intro.press("Enter");
  assert.equal(await page.locator("#wizard-job").inputValue(), summary);
  await button("Back").click();
  assert.equal(await intro.inputValue(), summary);
  await page.getByRole("button", { name: /^Plumbing/ }).click();
  assert.equal(await page.locator("#wizard-trade").inputValue(), "PLUMBER");
  assert.equal(await page.locator("#wizard-job").inputValue(), summary);
  await button("Continue").click();
  await page.locator("#wizard-suburb").fill("Paddington");
  await button("Continue").click();
  await button("Continue").click();
  assert.equal(state.searches.length, 0);
  state.people = [];
  await button("Show matches").click();
  await page.getByRole("heading", { name: "No matches found" }).waitFor();
  assert.equal(state.searches.length, 1);
  assert(!JSON.stringify(state.searches).includes(summary));
  assert.equal(state.requests.length, 0);
});

for (const width of [390, 1440]) {
  test(`sample job shows the correct total at all five steps at ${width}px`, async (t) => {
    const { page } = await session(t, width, 900);
    await page.goto(origin);
    const area = page.locator("#walkthrough");
    const labels = ["Estimated total", "Quote total", "Agreed total", "Invoice total", "Amount paid"];
    const desktop = width >= 1024;
    const tabs = area.getByRole("tab");
    const steps = area.locator("button[aria-expanded]:visible");
    if (desktop) await tabs.first().focus();
    for (const [index, label] of labels.entries()) {
      if (index && desktop) await page.keyboard.press(index === 4 ? "End" : "ArrowDown");
      if (index && !desktop) await steps.nth(index).press(index % 2 ? "Enter" : "Space");
      const panel = desktop ? area.getByRole("tabpanel") : area.locator(`#example-${index + 1}`);
      await panel.getByText(label, { exact: true }).waitFor();
      const markers = await (desktop ? tabs : steps).evaluateAll((buttons) =>
        buttons.map((button) => getComputedStyle(button.querySelector(".step-number")).backgroundColor),
      );
      assert.equal(markers.length, labels.length);
      assert.equal(new Set(markers).size, 2);
      assert(!markers.some((colour, i) => i !== index && colour === markers[index]));
      assert(await panel.getByText("$485.00", { exact: true }).isVisible());
      assert(await panel.getByText("GST included (AUD)", { exact: true }).isVisible());
      assert.equal(
        await area
          .getByText(/^(Estimated total|Quote total|Agreed total|Invoice total|Amount paid)$/)
          .filter({ visible: true })
          .count(),
        1,
      );
    }
    assert(await area.getByText("Card payment confirmed").filter({ visible: true }).isVisible());
    if (desktop) await page.keyboard.press("Home");
    else await area.getByRole("button", { name: "Restart walkthrough" }).click();
    await area.getByText("Estimated total", { exact: true }).filter({ visible: true }).waitFor();
  });
}

test("a jump to the sample loads its image when visibility changes arrive together", async (t) => {
  const { page, link } = await session(t);
  await page.addInitScript(() => {
    // Deliver both real positions together, as a fast jump can do before the next paint.
    window.IntersectionObserver = class extends IntersectionObserver {
      constructor(callback, options) {
        let initial;
        super((entries, observer) => {
          if (!entries[0].target.closest("#example-1")) return callback(entries, observer);
          if (!entries[0].isIntersecting) {
            initial = entries[0];
            window.sampleObserved = true;
          }
          if (entries.at(-1).isIntersecting) callback([initial, entries.at(-1)], observer);
        }, options);
      }
    };
  });
  await page.goto(origin);
  await page.waitForFunction(() => window.sampleObserved);
  await link("See a sample job").press("Enter");
  await waitForScreenshot(page, sampleImage("01-request"));
});

test("opening a mobile job step cannot pull focus back from a faster keyboard user", async (t) => {
  const { page, link } = await session(t);
  await page.goto(origin);
  await link("See a sample job").press("Enter");
  await waitForScreenshot(page, sampleImage("01-request"));
  const steps = page.locator("#walkthrough button[aria-expanded]:visible");
  // Move again in the same frame, before the open panel has finished scrolling.
  await steps.evaluateAll((buttons) => {
    buttons[1].click();
    buttons[2].focus();
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  });
  assert.equal(await steps.nth(1).getAttribute("aria-expanded"), "true");
  assert(await steps.nth(2).evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Space");
  await page.locator("#example-3").getByText("Agreed total").waitFor();
});

for (const width of [320, 352, 1152]) {
  test(`home actions fit and lead to the intended destinations at ${width}px`, async (t) => {
    const { page, link } = await session(t, width, 720);
    await page.goto(origin);
    await page.evaluate(() => document.fonts.ready);
    const header = page.locator("header");
    await link("Skip to main content").press("Enter");
    await page.locator("main:focus").waitFor();
    for (const selector of [
      "header",
      "main > section:first-child",
      "#payments",
      "#pricing",
      '[aria-labelledby="final-cta-heading"]',
    ]) {
      const action = page.locator(selector).getByRole("link", { name: "Start free", exact: true });
      assert.equal(await action.getAttribute("href"), "/join");
      const box = await action.boundingBox();
      assert(box.x >= 0 && box.x + box.width <= width);
      assert(box.height >= (selector === "header" ? 48 : 54));
    }
    assert.equal(await header.locator('a[href="/sign-in"]').count(), 1);
    assert(await header.evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (width >= 1152) {
      const wrapped = await header.locator("nav > a").evaluateAll((items) =>
        items.some((el) => el.getBoundingClientRect().height > 48),
      );
      assert(!wrapped, "Primary navigation should fit on one line");
    }
    assert.equal(await link("See tradie features").getAttribute("href"), "/for-tradies");
    assert.equal(await page.locator("#payments :is(a, button) img").count(), 0);
    const logos = page.locator("#payments").getByRole("group", { name: "Supported payment methods" });
    assert.deepEqual(await logos.getByRole("img").evaluateAll((images) => images.map((img) => img.alt)),
      ["Visa", "Mastercard", "Stripe"]);
    assert(await logos.evaluate((group) => {
      const rect = group.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && group.scrollWidth <= group.clientWidth &&
        [group, ...group.querySelectorAll("span")].every((el) =>
          getComputedStyle(el).backgroundColor === "rgba(0, 0, 0, 0)");
    }), "Payment marks should fit directly on the green section");
    await link("See a sample job").press("Enter");
    await page.waitForURL(origin + "/#walkthrough");
    const area = page.locator("#walkthrough");
    assert(await area.evaluate((el) => document.activeElement === el));
    const bar = await header.boundingBox();
    assert((await area.boundingBox()).y >= bar.y + bar.height);
    await page.goBack();
    await page.locator('a[href="#walkthrough"]:focus').waitFor();
    await page.locator('#payments a[href="/join"]').press("Enter");
    await page.waitForURL(origin + "/join");
    await page.goBack();
    await page.locator('#payments a[href="/join"]:focus').waitFor();
  });
}

test("Back from registration restores the visible header action when the menu has closed", async (t) => {
  const { page, link, button } = await session(t);
  await page.goto(origin);
  await link("See a sample job").tap();
  await page.waitForURL(origin + "/#walkthrough");
  await button("Open navigation menu").tap();
  await page.getByRole("dialog").getByRole("link", { name: "Start free" }).tap();
  await page.waitForURL(origin + "/join");
  await page.goBack();
  await page.waitForURL(origin + "/#walkthrough");
  await page.locator('header a[href="/join"]:focus').waitFor();
  assert(await page.getByRole("dialog").isHidden());
});

test("the mobile home page shows the free limit, example and both available plans in order", async (t) => {
  const { page, link } = await session(t);
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
  const hero = page.locator("main > section:first-child");
  assert.equal(await page.getByRole("heading", { level: 1 }).count(), 1);
  assert.deepEqual(await page.locator("main > section[id]").evaluateAll((els) => els.map((e) => e.id)), [
    "benefits", "ai-preview", "walkthrough", "payments", "pricing", "business-panel", "industries", "faq",
  ]);
  const unresolved = await page.locator('a[href*="#"]').evaluateAll((links) =>
    links.filter((a) => a.pathname === "/" && !document.getElementById(a.hash.slice(1))).map((a) => a.href),
  );
  assert.deepEqual(unresolved, []);
  for (const item of [
    hero.getByRole("link", { name: "Start free" }),
    hero.getByText("Up to 30 jobs a month on Free."),
    hero.getByText("No credit card required."),
  ]) {
    const box = await item.boundingBox();
    assert(box.y > 0 && box.y + box.height <= 844);
  }
  const draft = hero.getByRole("img", { name: /Draft invoice/ });
  assert((await draft.boundingBox()).y < 844);
  assert.equal(await hero.locator('a[href="/find"]').count(), 1);
  assert.equal(await page.locator("#faq details > summary").count(), 10);

  const pricing = page.locator("#pricing");
  assert((await pricing.boundingBox()).y < 6000);
  await link("See plans").press("Enter");
  await page.waitForURL(origin + "/#pricing");
  await page.locator("#pricing:focus").waitFor();
  const header = await page.locator("header").boundingBox();
  assert((await pricing.boundingBox()).y >= header.y + header.height);
  assert.deepEqual(await pricing.getByRole("heading", { level: 3 }).allTextContents(), ["Free", "Solo", "Team"]);
  const [free, solo] = await pricing.getByRole("article").allTextContents();
  assert.match(free, /A\$0.*Up to 30 jobs a month.*No credit card required/);
  assert.match(solo, /A\$29.*A\$19.*first 3 months after launch.*stay subscribed/);
  assert.match(solo, /Everything in Free, plus/);
  for (const benefit of ["Schedule jobs", "photos offline", "quotes", "Unlimited invoices", "Stripe", "bank transfers", "receipts"]) {
    assert(free.includes(benefit), `Missing Free benefit: ${benefit}`);
  }
  for (const benefit of ["Unlimited jobs", "live trip", "Tap to Pay", "attach receipts", "BAS", "Xero", "insurance reminders"]) {
    assert(solo.includes(benefit), `Missing Solo benefit: ${benefit}`);
  }
  for (const card of await pricing.getByRole("article").all()) {
    assert.equal(await card.getByRole("listitem").count(), 7);
  }
  assert.equal(await link("Check offer terms").getAttribute("href"), "/offer#fine");
  assert.equal(await link("Review Solo").getAttribute("href"), "/billing");
  const team = pricing.locator(".team-notice");
  assert(await team.getByText("Coming soon", { exact: true }).isVisible());
  assert(await team.getByText("For tradies who run a small crew.").isVisible());
  assert.doesNotMatch(await team.innerText(), /\$|a month/);
  assert.equal(await team.locator("a, button, [tabindex], ul").count(), 0);
  await link("Review Solo").focus();
  await focusNext(page);
  assert(await pricing.locator("summary").evaluate((el) => el === document.activeElement));
  await pricing.locator("summary").press("Space");
  const comparison = pricing.getByRole("table", { name: "Monthly plan features" });
  assert.deepEqual(await comparison.getByRole("columnheader").allTextContents(), ["Feature", "Free", "Solo"]);
  assert.equal(await comparison.getByRole("rowheader").count(), 14);
  const values = (name) => comparison.getByRole("row", { name }).getByRole("cell").allTextContents();
  assert.deepEqual(await values("Monthly jobs"), ["Up to 30", "Unlimited"]);
  for (const name of ["Offline notes", "Online quote approval", "Unlimited invoices", "Payment receipts"]) {
    assert.deepEqual(await values(name), ["Included", "Included"], name);
  }
  for (const name of ["Live trip tracking", "Tap to Pay", "Expenses", "BAS estimates", "Xero", "renewal reminders"]) {
    assert.deepEqual(await values(name), ["No", "Included"], name);
  }
  await page.goBack();
  await page.locator('a[href="#pricing"]:focus').waitFor();
});

test("plan drawings leave prices clear and the comparison fits at double text size", async (t) => {
  const { page } = await session(t, 1440, 900);
  await page.goto(origin + "/#pricing");
  const pricing = page.locator("#pricing");
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await pricing.getByRole("img").count(), 0);
  const drawings = pricing.locator("article img");
  assert.equal(await drawings.count(), 2);
  await drawings.evaluateAll((images) => Promise.all(images.map((image) => image.decode())));

  const team = pricing.locator(".team-notice");
  const solo = pricing.getByRole("article").last();
  for (const width of [1440, 1152, 1151, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    const card = await solo.boundingBox();
    const notice = await team.boundingBox();
    const locker = await team.locator(".team-locker").boundingBox();
    if (width >= 1152) {
      assert(notice.x > card.x + card.width && notice.y === card.y);
      assert(locker.width > notice.width / 2);
    } else {
      assert(notice.y > card.y + card.height);
      const status = await team.getByText("Coming soon").boundingBox();
      assert(locker.x > status.x + status.width);
      assert(notice.height < card.height / 2);
    }
    for (const plan of await pricing.getByRole("article").all()) {
      const price = await plan.locator("p").first().boundingBox();
      const drawing = await plan.locator("img").boundingBox();
      assert(drawing && drawing.x > price.x + price.width, `Price obscured at ${width}px`);
      const action = await plan.getByRole("link").last().boundingBox();
      const box = await plan.boundingBox();
      assert(action.y + action.height < box.y + box.height, `Action touches the edge at ${width}px`);
    }
  }
  await pricing.locator("summary").press("Enter");
  await pricing.getByRole("table").waitFor();
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  for (const width of [320, 330, 390, 768, 1152, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const fits = await pricing.locator(".plan-grid, article, .team-notice, .team-notice p, details, th, td").evaluateAll((items) =>
      items.every((el) => el.scrollWidth <= el.clientWidth),
    );
    assert(fits, `Pricing overflows at ${width}px with double text size`);
  }
});

test("the example day leads to the trip preview and restores focus on Back", async (t) => {
  const { page } = await session(t);
  await page.goto(origin + "/#business-panel");
  const day = page.getByRole("region", { name: "Your day, at a glance." });
  assert.deepEqual(await day.getByRole("heading", { level: 3 }).allTextContents(), [
    "Today’s schedule", "December overview", "Expenses and receipts", "Licence and insurance reminders",
  ]);
  assert(await day.getByText("Example day").isVisible());
  assert(await day.getByText("Example report").isVisible());
  assert.deepEqual(await day.locator("time").allTextContents(), ["8:30 am", "1:30 pm", "3:30 pm"]);
  const next = day.locator("ol li").last();
  assert.match(await next.innerText(), /Up next/);
  assert(await next.getByText("Bathroom rough-in").isVisible());
  assert.equal(await day.getByRole("link").count(), 1);
  const preview = next.getByRole("link", { name: "Preview trip tracking" });
  assert.equal(await preview.getAttribute("href"), "/track/demo-tk-4821");
  assert((await preview.boundingBox()).height >= 44);
  await page.locator("#pricing summary").focus();
  await focusNext(page);
  assert(await preview.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Enter");
  await page.waitForURL(origin + "/track/demo-tk-4821");
  await page.goBack();
  await day.locator('[data-home-action="tracking"]:focus').waitFor();
});

test("the single monthly report keeps each amount intact and separated at double text size", async (t) => {
  const { page } = await session(t);
  await page.goto(origin + "/#business-panel");
  await page.evaluate(() => document.fonts.ready);
  const day = page.locator("#business-panel");
  assert.deepEqual(await day.locator("dt").allTextContents(), ["Paid this month", "Outstanding", "Booking requests"]);
  assert.deepEqual(await day.locator("dd").allTextContents(), ["$14,820.00", "$1,240.00", "4 new"]);
  assert.equal(await day.getByText("$14,820.00", { exact: true }).count(), 1);
  assert.equal(await day.getByText("$1,240.00", { exact: true }).count(), 1);
  assert.deepEqual(await day.locator("ul li > span").allTextContents(), ["+$485.00", "+$310.00", "+$890.00"]);
  for (const size of [100, 200]) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = value + "%"; }, size);
    for (const width of [320, 360, 390, 768, 976, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const fits = await day.evaluate((section) => {
        const values = Array.from(section.querySelectorAll("dd, ul li > span"), (el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect();
        });
        const report = section.querySelector(".day-report").getBoundingClientRect();
        return values.every((value, i) => {
          if (value.left < report.left || value.right > report.right) return false;
          const previous = values[i - 1];
          return !previous || value.top >= previous.bottom || value.left >= previous.right + 8;
        }) && [...section.querySelectorAll("div, p, h3, dd, a")].every((el) => el.scrollWidth <= el.clientWidth + 1);
      });
      assert(fits, `Day or totals overflow at ${width}px with ${size}% text`);
    }
  }
});

// ADR-0155 / 0177. Share the server's HTTPS WEB_APP_URL and BUSINESS_PANEL_URL
// with this test. Browser navigation stays on loopback, with the add-on disabled.
test("Solo has a fixed sign-in destination and survives provider failure and account setup", async (t) => {
  const { page, button, link } = await session(t);
  const webOrigin = new URL(process.env.WEB_APP_URL || origin).origin;
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "GET,POST,OPTIONS",
  };
  let ready = false;
  await page.route("**/api/v1/onboarding/status", (route) => route.fulfill({
    headers,
    json: { data: { can_access_app: ready, onboarding_status: "MANUAL_REVIEW", documents: [] } },
  }));
  await page.route("**/api/auth/sign-in/social", (route) => route.fulfill({
    headers, status: route.request().method() === "OPTIONS" ? 204 : 400,
  }));

  async function providerRequest(query, destination = "https://outside.invalid/sites") {
    const target = new URL("/sign-in?" + query, origin);
    if (destination) target.searchParams.set("return_to", destination);
    await page.goto(target.href);
    const request = page.waitForRequest((req) =>
      req.method() === "POST" && req.url().endsWith("/api/auth/sign-in/social"));
    await button("Google").click();
    return (await request).postDataJSON();
  }
  const solo = await providerRequest("intent=solo");
  assert.equal(solo.callbackURL, webOrigin + "/billing");
  const providerError = "/sign-in?intent=solo&error=provider";
  assert.equal(solo.errorCallbackURL, webOrigin + providerError);
  await page.goto(origin + providerError);
  await link("Start free here").press("Enter");
  await page.waitForURL(origin + "/join?intent=solo");
  await page.getByRole("heading", { name: "Licences and insurance" }).waitFor();
  const signInLinks = await page.getByRole("link", { name: "Sign in" }).all();
  assert(signInLinks.length);
  for (const item of signInLinks) assert.equal(await item.getAttribute("href"), "/sign-in?intent=solo");
  await button("Skip for now").click();
  await button("Check status and documents").waitFor();
  assert.equal(await link("Review Solo").count(), 0);
  ready = true;
  await button("Check status and documents").click();
  await page.getByRole("heading", { name: "You’re already set up" }).waitFor();
  assert.equal(await link("Review Solo").getAttribute("href"), "/billing");

  const fallback = await providerRequest("intent=solo&intent=other");
  const callback = new URL(fallback.callbackURL);
  assert.equal(callback.origin, webOrigin);
  assert.equal(callback.pathname, "/sign-in/complete");
  const panel = new URL(callback.searchParams.get("return_to"));
  if (process.env.BUSINESS_PANEL_URL) assert.equal(panel.origin, new URL(process.env.BUSINESS_PANEL_URL).origin);
  assert.equal(panel.pathname, "/dashboard");
  const direct = new URL((await providerRequest("", "")).callbackURL);
  assert.equal(direct.searchParams.get("return_to"), panel.href);
  for (const [requested, expected] of [
    ["/sites", "/dashboard"],
    ["/dashboard/schedule", "/dashboard/schedule"],
    ["/dashboard/customers?customer=example", "/dashboard/customers?customer=example"],
  ]) {
    const result = new URL((await providerRequest("", new URL(requested, panel.origin).href)).callbackURL);
    assert.equal(result.searchParams.get("return_to"), new URL(expected, panel.origin).href);
  }
  assert(!fallback.callbackURL.includes("outside.invalid"));
  assert.equal(await link("Start free here").getAttribute("href"), "/join");
  ready = false;
  await link("Start free here").press("Enter");
  await button("Skip for now").click();
  await button("Connect bank with Stripe").waitFor();
});

test("the home page shares the same title, description and brand image across previews", async (t) => {
  const { page } = await session(t);
  await page.goto(origin);
  const meta = (key) => page.locator(`meta:is([name="${key}"],[property="${key}"])`).getAttribute("content");
  const title = await page.title();
  const description = await meta("description");
  assert.match(title, /Job management and GST invoices for Australian tradies \| TradieKite/);
  assert.match(description, /30 jobs a month/);
  for (const name of ["og", "twitter"]) {
    assert.equal(await meta(name + ":title"), title);
    assert.equal(await meta(name + ":description"), description);
    const image = new URL(await meta(name + ":image"));
    assert.equal(image.pathname, "/og-image.png");
    if (["localhost", "127.0.0.1"].includes(image.hostname)) {
      assert.equal(image.port, new URL(origin).port);
    }
  }
});

test("the home intro keeps actions still and stops when reduced motion is enabled", async (t) => {
  const { page } = await session(t);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    window.intro = [];
    document.addEventListener("animationstart", (event) => {
      if (!event.animationName.startsWith("home-")) return;
      window.intro.push(event.animationName);
      // Hold the actual CSS animation to check the intermediate frame on slower machines.
      for (const animation of event.target.getAnimations()) animation.pause();
    });
  });
  await page.goto(origin);
  await page.waitForFunction(() => window.intro.includes("home-invoice"));
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(await page.evaluate(() => window.intro.sort()), ["home-invoice", "home-pen", "home-photo"]);
  const cta = page.locator('[data-home-action="hero"]');
  const before = await cta.boundingBox();
  const img = page.locator(".job-invoice");
  assert(await img.evaluate((el) => getComputedStyle(el).transform !== "none"));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => {
    const invoice = getComputedStyle(document.querySelector(".job-invoice"));
    return invoice.opacity === "1" && invoice.transform === "none";
  });
  assert.deepEqual(await cta.boundingBox(), before);
  await page.reload();
  assert.deepEqual(await page.evaluate(() => window.intro), []);
  assert(await img.evaluate((el) => getComputedStyle(el).opacity === "1"));
  assert(await page.locator("#pricing li").evaluateAll((items) =>
    items.length > 0 && items.every((item) => getComputedStyle(item.querySelector("svg")).opacity === "1"),
  ));
});

test("Back from the main navigation does not replay the invoice", async (t) => {
  const { page } = await session(t, 1440, 900);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(origin);
  await page.locator('[data-reveal="ready"]').first().waitFor({ state: "attached" });
  await page.locator('header a[href="/for-tradies"]').click();
  await page.waitForURL(origin + "/for-tradies");
  await page.goBack();
  await page.waitForURL(origin + "/");
  await page.locator('[data-reveal="ready"]').first().waitFor({ state: "attached" });
  assert(await page.locator(".job-invoice").evaluate((el) =>
    getComputedStyle(el).animationName === "none" && getComputedStyle(el).opacity === "1",
  ));
});

test("entering a fragment skips the intro and each plan reveals its own checks once", async (t) => {
  const { page } = await session(t);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    window.intros = 0;
    window.checks = 0;
    document.addEventListener("animationstart", (event) => {
      if (event.animationName === "home-invoice") window.intros++;
    });
    document.addEventListener("transitionrun", (event) => {
      if (event.target.matches("#pricing li svg") && event.propertyName === "opacity") window.checks++;
    });
  });
  await page.goto(origin + "/#payments");
  const plans = page.locator("#pricing article ul");
  const [freeCount, soloCount] = await plans.evaluateAll((lists) => lists.map((list) => list.childElementCount));
  const reveal = (index) => plans.nth(index).evaluate((el) => el.scrollIntoView({ block: "center" }));
  await reveal(0);
  await page.waitForFunction((count) => window.checks >= count, freeCount);
  assert.equal(await page.evaluate(() => window.checks), freeCount);
  await reveal(1);
  await page.waitForFunction((count) => window.checks >= count, freeCount + soloCount);
  await reveal(0);
  await plans.first().evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished)),
  );
  assert.equal(await page.evaluate(() => window.checks), freeCount + soloCount);
  assert.equal(await page.evaluate(() => window.intros), 0);
});

async function approachFromBelow(locator) {
  await locator.evaluate((node) => {
    const top = scrollY + node.getBoundingClientRect().top - innerHeight * 0.65;
    scrollTo({ top, behavior: "instant" });
  });
}

test("trade examples are read-only and each directory link restores focus on Back", async (t) => {
  const { page, state } = await session(t);
  await page.goto(origin + "/#industries");
  const section = page.getByRole("region", { name: "Built for your trade." });
  const nav = section.getByRole("navigation", { name: "Find a local tradie" });
  const trades = [
    ["Plumbing", "PLUMBER"],
    ["Electrical", "ELECTRICIAN"],
    ["Carpentry", "CARPENTER"],
    ["Air conditioning", "HVAC"],
    ["Painting", "PAINTER"],
  ];
  assert.equal(await section.getByRole("img").count(), 4);
  assert.equal(await section.getByRole("link").count(), trades.length);
  assert.deepEqual(await nav.getByRole("link").allTextContents(), trades.map(([label]) => label));
  await page.locator('[data-home-action="tracking"]').focus();
  for (const [label, code] of trades) {
    const target = nav.getByRole("link", { name: label, exact: true });
    await focusNext(page);
    assert(await target.evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Enter");
    await page.waitForURL(origin + "/find?trade=" + code);
    await page.waitForFunction((label) => document.querySelector("#find-trade")?.value === label, label);
    await page.getByRole("link", { name: "View profile for Creek Plumbing" }).waitFor();
    assert.equal(state.searches.at(-1).get("trade"), code);
    await page.goBack();
    await target.and(page.locator(":focus")).waitFor();
    const box = await target.boundingBox();
    assert(box.y >= 0 && box.y + box.height <= page.viewportSize().height, label);
  }
});

test("trade photos, captions and directory targets fit through double text size", async (t) => {
  const { page } = await session(t);
  await page.goto(origin + "/#industries");
  await page.evaluate(() => document.fonts.ready);
  const section = page.locator("#industries");
  for (const size of [100, 200]) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = value + "%"; }, size);
    for (const width of [320, 360, 390, 768, 1008, 1024, 1312, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const result = await section.evaluate((el) => {
        const links = Array.from(el.querySelectorAll("a"), (a) => a.getBoundingClientRect());
        const fits = [el, ...el.querySelectorAll("p, h2, h3, a, nav")].every(
          (item) => item.scrollWidth <= item.clientWidth + 1,
        );
        // Legacy text-base utilities can set a near-white colour instead of font size.
        const readable = [...el.querySelectorAll(".trade-copy p, a")].every((item) => {
          const sample = item.matches("a") ? el.querySelector("nav h3") : el;
          return getComputedStyle(item).color === getComputedStyle(sample).color;
        });
        return {
          fits,
          readable,
          targets: links.every((r) => r.width >= 44 && r.height >= 44),
          rows: new Set(links.map((r) => r.top)).size,
        };
      });
      const at = width + "px with " + size + "% text";
      assert(result.fits && result.readable && result.targets, at);
      if (width >= 768 && size === 100) assert.equal(result.rows, 1, at);
    }
  }
});

for (const [width, delays] of [
  [390, [0, 0, 0, 0]],
  [768, [0, 90, 0, 90]],
  [1440, [0, 90, 180, 270]],
]) {
  test(`trade cards rise once and reset the delay on each row at ${width}px`, async (t) => {
    const { page } = await session(t, width, 900);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto(origin);
    const gallery = page.locator("#industries");
    await gallery.locator('[data-reveal="ready"]').first().waitFor({ state: "attached" });
    await gallery.evaluate((section) => {
      window.rises = [];
      section.addEventListener("animationstart", (event) => {
        if (event.animationName !== "home-rise" || !event.target.querySelector("img")) return;
        const cards = Array.from(section.querySelectorAll("[data-rise=parts]"));
        const index = cards.indexOf(event.target.closest("[data-rise]"));
        window.rises.push([index, 1000 * parseFloat(getComputedStyle(event.target).animationDelay)]);
      });
    });
    const cards = gallery.locator("[data-rise=parts]");
    for (const [index, card] of (await cards.all()).entries()) {
      if (await card.getAttribute("data-reveal") === "ready") await approachFromBelow(card);
      await page.waitForFunction((i) =>
        document.querySelectorAll("#industries [data-rise=parts]")[i].dataset.reveal !== "ready",
      index);
    }
    await page.waitForFunction(() => window.rises.length >= 4);
    await page.waitForFunction(() =>
      document.querySelectorAll('#industries [data-rise="parts"][data-reveal="visible"]').length === 4,
    );
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await approachFromBelow(cards.first());
    await page.waitForFunction(() =>
      document.querySelector("#industries img").getBoundingClientRect().top < innerHeight,
    );
    const rises = await page.evaluate(() => window.rises.sort((a, b) => a[0] - b[0]));
    assert.deepEqual(rises, delays.map((delay, index) => [index, delay]));
  });
}

test("moving focus to a plan finishes its reveal without moving the call to action", async (t) => {
  const { page } = await session(t, 1440, 900);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(origin);
  const plan = page.locator("#pricing article").first();
  await page.locator('#pricing article[data-reveal="ready"]').first().waitFor({ state: "attached" });
  await plan.evaluate((el) => {
    el.addEventListener("animationstart", (event) => {
      if (event.animationName === "home-rise") {
        for (const animation of event.target.getAnimations()) animation.pause();
      }
    });
  });
  await approachFromBelow(plan);
  await page.waitForFunction(() =>
    document.querySelector("#pricing article h3").getAnimations().some((a) => a.playState === "paused"),
  );
  const link = plan.getByRole("link", { name: "Start free" });
  const before = await link.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  await link.focus();
  assert(await link.evaluate((el) => document.activeElement === el));
  assert.equal(await link.evaluate((el) => el.getBoundingClientRect().top + scrollY), before);
  assert.equal(await plan.locator("h3").evaluate((el) => getComputedStyle(el).opacity), "1");
  assert.equal(await page.locator('#pricing [data-rise]:not([data-reveal="visible"])').count(), 0);
});

test("a direct FAQ link and a switch to reduced motion skip pending reveals", async (t) => {
  const { page } = await session(t);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(origin + "/#faq");
  await page.locator('#faq [data-rise="parts"][data-reveal="visible"]').waitFor();
  await page.locator("#faq summary").first().press("Space");
  assert.equal(await page.locator("#faq details[open]").count(), 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => !document.querySelector('[data-rise]:not([data-reveal="visible"])'));
  assert(await page.locator("[data-lift]").evaluateAll((parts) =>
    parts.every((el) => getComputedStyle(el).opacity === "1"),
  ));
});

test("the sample image transitions in both directions, including a cached step", async (t) => {
  const { page } = await session(t, 1440, 900);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(origin + "/#walkthrough");
  await waitForScreenshot(page, sampleImage("01-request"));
  const area = page.locator("#walkthrough");
  await area.evaluate((el) => {
    window.slides = [];
    el.addEventListener("transitionrun", (event) => {
      if (event.target.tagName === "IMG" && event.propertyName === "transform") {
        window.slides.push(el.dataset.direction);
        if (window.slides.length === 2) {
          for (const animation of event.target.getAnimations()) animation.pause();
        }
      }
    });
  });
  const selected = area.getByRole("tab", { selected: true });
  await selected.press("ArrowRight");
  await waitForScreenshot(page, sampleImage("02-quote"));
  await page.waitForFunction(() => window.slides.length === 1);
  await selected.press("ArrowLeft");
  await waitForScreenshot(page, sampleImage("01-request"));
  await page.waitForFunction(() => window.slides.length === 2);
  assert.deepEqual(await page.evaluate(() => window.slides), ["forward", "backward"]);
  assert(await selected.evaluate((el) => document.activeElement === el));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => {
    const img = document.querySelector("#walkthrough-panel img");
    return img.getAnimations().length === 0 && getComputedStyle(img).opacity === "1";
  });
  assert(await selected.evaluate((el) => document.activeElement === el));
});

test("the home drawing stays decorative and leaves the hero links usable", async (t) => {
  const { page } = await session(t, 1728, 1000);
  const drawings = new Set();
  page.on("response", (res) => {
    const { pathname } = new URL(res.url());
    if (res.ok() && pathname.startsWith("/images/hero/")) drawings.add(pathname);
  });
  await page.goto(origin);
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(drawings, new Set(["/images/hero/elevation.svg", "/images/hero/floor-plan.svg"]));

  const hero = page.locator(".home-hero");
  const layers = () => hero.evaluate((section) => [
    getComputedStyle(section, "::before"),
    getComputedStyle(section, "::after"),
    getComputedStyle(section.querySelector("figure"), "::before"),
  ].filter((style) => style.content !== "none").map((style) => style.pointerEvents));
  for (const width of [1728, 1024, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.equal(await hero.getByRole("img").count(), 2);
    assert.deepEqual(await layers(), width === 1024 ? ["none"] : ["none", "none"]);
    for (const action of await hero.getByRole("link").all()) await action.click({ trial: true });
  }
  await page.emulateMedia({ media: "print" });
  assert.deepEqual(await layers(), []);
});

test("a broken hero image preserves the sample label, layout and routes", async (t) => {
  const { page, link } = await session(t);
  await page.route(/trade_plumbing|04-invoice-draft/, (route) => route.fulfill({ status: 503 }));
  await page.goto(origin);
  const hero = page.locator("main > section:first-child");
  const frame = hero.locator(".phone-frame");
  await frame.getByText("App screenshot unavailable").waitFor();
  assert.match(await frame.innerText(), /Draft invoice INV-0148/);
  assert.equal(await frame.locator(".phone-screen").count(), 0);
  const box = await frame.boundingBox();
  assert(Math.abs(box.height / box.width - 2622 / 1206) < 0.01);
  assert(await hero.getByText("Sample invoice").isVisible());
  assert.equal(await hero.getByRole("link", { name: "Start free" }).getAttribute("href"), "/join");
  await link("See a sample job").tap();
  await waitForScreenshot(page, sampleImage("01-request"));
});

test("phone frames and sample totals fit at double text size", async (t) => {
  const { page } = await session(t);
  await page.goto(origin + "/#walkthrough");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const frame = page.locator("#walkthrough .phone-frame:visible");
    await frame.scrollIntoViewIfNeeded();
    await frame.locator(".phone-screen img").waitFor();
    const total = page.locator("#walkthrough").getByText("$485.00", { exact: true }).filter({ visible: true });
    const intact = await total.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
    });
    assert(intact, `Sample total wraps or clips at ${width}px with double text size`);
    for (const selector of [".home-hero", "#walkthrough"]) {
      const fits = await page.locator(selector).evaluate((section) =>
        section.scrollWidth <= section.clientWidth,
      );
      assert(fits, `${selector} overflows at ${width}px`);
    }
  }
});

function sampleImage(name) {
  return `/images/walkthrough/blue/${name}.png`;
}

const draftInvoice = sampleImage("04-invoice-draft");

async function checkPhoneFrame(image) {
  const { camera, home, rim, width, height } = await image.evaluate((img) => {
    const display = img.closest(".phone-screen");
    const style = (el, pseudo) => {
      const css = getComputedStyle(el, pseudo);
      return {
        content: css.content, pointer: css.pointerEvents,
        width: parseFloat(css.width), height: parseFloat(css.height),
        left: parseFloat(css.left), top: parseFloat(css.top), bottom: parseFloat(css.bottom),
      };
    };
    const { width, height } = display.getBoundingClientRect();
    return {
      camera: style(display, "::before"), home: style(display, "::after"),
      rim: style(display.closest(".phone-frame"), "::before"), width, height,
    };
  });
  for (const part of [camera, home, rim]) {
    assert.notEqual(part.content, "none");
    assert.equal(part.pointer, "none");
  }
  assert(rim.width > width && rim.height > height);
  // Keep both details centred and clear of the status icons and bottom action.
  assert(Math.abs(camera.left - width / 2) < 1 && Math.abs(home.left - width / 2) < 1);
  assert(camera.width < width * 0.4 && camera.top + camera.height < height * 0.065);
  assert(home.width > width * 0.28 && home.height >= 2 && home.bottom + home.height < height * 0.025);
}

async function waitForScreenshot(page, path) {
  // WebKit may change its srcset candidate while the image is being decoded.
  await page.waitForFunction((expected) => {
    const img = document.querySelector("#walkthrough img");
    if (!img?.complete || !img.naturalWidth) return false;
    const url = new URL(img.currentSrc);
    return (url.searchParams.get("url") || url.pathname) === expected;
  }, path);
}

for (const width of [390, 1440]) {
  test(`the sample job shows one real screenshot at a time and returns focus at ${width}px`, async (t) => {
    const { page, link, button } = await session(t, width, 900);
    const steps = [
      ["01-request", "View quote"],
      ["02-quote", "See completed job"],
      ["03-completed", "View draft invoice"],
      ["04-invoice-draft", "See paid invoice"],
      ["05-paid", "Restart walkthrough"],
    ];
    const area = page.locator("#walkthrough");
    const screens = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      const asset = url.searchParams.get("url") || url.pathname;
      if (asset.startsWith("/images/walkthrough/")) screens.push(asset);
    });
    await page.goto(origin);
    const hero = page.locator("main figure");
    assert(await hero.getByText("Sample invoice").isVisible());
    assert.equal(await hero.locator("a, button").count(), 0);
    const invoice = hero.getByRole("img", { name: /Draft invoice/ });
    assert(await invoice.evaluate((img) => img.naturalWidth > 0));
    await checkPhoneFrame(invoice);
    assert.deepEqual(screens, [draftInvoice]);
    await link("See a sample job").click();
    const expected = [draftInvoice];
    for (const [index, [name, action]] of steps.entries()) {
      const path = sampleImage(name);
      await area
        .getByText(`Sample job · Step ${index + 1} of 5`)
        .filter({ visible: true })
        .waitFor();
      const image = area.getByRole("img");
      await image.scrollIntoViewIfNeeded();
      await waitForScreenshot(page, path);
      assert(await image.getAttribute("alt"));
      await checkPhoneFrame(image);
      // Step four may reuse the hero's bitmap or request a different srcset width.
      if (path !== draftInvoice || screens.length > expected.length) expected.push(path);
      assert.deepEqual(screens, expected);
      const fullSize = area.getByRole("link", { name: /View full size.*new tab/ });
      assert.equal(await fullSize.getAttribute("href"), path);
      assert.equal(await fullSize.getAttribute("target"), "_blank");
      const original = await page.request.get(origin + `/images/walkthrough/${name}.png`);
      assert.equal(original.url(), origin + path);
      assert.equal(original.status(), 200);
      assert.equal(original.headers()["content-type"], "image/png");
      if (width < 1024) await button(action).tap();
      else await button(action).press("Enter");
      const next = ((index + 1) % steps.length) + 1;
      const selected =
        width < 1024
          ? `[aria-controls="example-${next}"][aria-expanded="true"]`
          : `#walkthrough-tab-${next}[aria-selected="true"]`;
      await area.locator(`${selected}:focus`).waitFor();
    }
  });
}

test("a slow or broken screenshot never blocks reading or advancing the example", async (t) => {
  const { page, button, link } = await session(t);
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(/walkthrough.*01-request/, async (route) => {
    await pending;
    await route.fulfill({ status: 503 });
  });
  await page.goto(origin);
  await link("See a sample job").tap();
  const panel = page.locator("#example-1");
  try {
    await panel.getByRole("img").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const height = (await panel.boundingBox()).height;
    assert(await button("View quote").isEnabled());
    release();
    await panel.getByText("App screenshot unavailable").waitFor();
    assert(Math.abs((await panel.boundingBox()).height - height) < 1);
    assert(await panel.getByText("Estimated total").isVisible());
    await button("View quote").tap();
    await waitForScreenshot(page, sampleImage("02-quote"));
  } finally {
    release();
  }
});

async function billingSession(t) {
  const ui = await session(t, 320, 720);
  const headers = {
    "access-control-allow-origin": origin,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type,x-expected-profile-id",
    "access-control-allow-methods": "GET,POST,OPTIONS",
  };
  const mock = {
    plan: { code: "SOLO", priceCents: 1900, currency: "AUD", billingInterval: "MONTH", checkoutAvailable: true },
    account: { profileId: "owner", planCode: "FREE", canManageBilling: false, checkoutPending: false },
    posts: [],
  };
  await ui.page.route("**/api/v1/billing/*", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split("/").at(-1);
    const respond = (data) => route.fulfill({ headers, json: { data } });
    const fail = (status, code) => route.fulfill({ headers, status, json: { error: { code } } });
    if (request.method() === "OPTIONS") return route.fulfill({ headers, status: 204 });
    if (path === "plans") return respond({ plans: [mock.plan] });
    if (path === "subscription") {
      if (mock.offline) return route.abort();
      if (mock.denied) return fail(...mock.denied);
      return respond(mock.account);
    }
    mock.posts.push([path, request.postDataJSON(), request.headers()["x-expected-profile-id"]]);
    if (mock.reject) return fail(...mock.reject);
    return respond(mock.urls);
  });
  return { ...ui, mock, visit: (query = "") => ui.page.goto(origin + "/billing" + query) };
}

test("Solo asks guests to sign in, sends unfinished profiles to setup and blocks non-owners", async (t) => {
  const { page, mock, visit, link } = await billingSession(t);
  mock.denied = [401, "UNAUTHORIZED"];
  await visit("?return=success");
  await page.getByText("A$19", { exact: true }).waitFor();
  assert.equal(await link("Sign in to continue").getAttribute("href"), "/sign-in?intent=solo");
  assert.equal(await link("Create a free account").getAttribute("href"), "/join?intent=solo");
  mock.denied = [403, "ONBOARDING_INCOMPLETE"];
  await visit();
  assert.equal(await link("Check account setup").getAttribute("href"), "/join?intent=solo");
  mock.denied = [403, "BILLING_OWNER_REQUIRED"];
  await visit();
  await page.getByText(/Only the account owner/).waitFor();
  assert.equal(await page.getByRole("button", { name: /Stripe|subscription/ }).count(), 0);
  assert.deepEqual(mock.posts, []);
});

test("Solo requires confirmation, sends a single profile-bound request and refuses a spoofed Stripe URL", async (t) => {
  const { page, mock, visit, button } = await billingSession(t);
  mock.plan.priceCents = 2900;
  mock.urls = { checkoutUrl: "https://checkout.stripe.com.invalid/redirect" };
  await visit("?plan=FREE&return_to=https://outside.invalid");
  const buy = button("Continue to Stripe");
  await buy.waitFor();
  assert.equal(await page.getByText("A$29", { exact: true }).count(), 1);
  assert.equal(await page.getByText(/founding price/).count(), 0);
  assert.equal(await page.locator("h1").count(), 1);
  assert.match(await page.locator("main").ariaSnapshot(), /heading "Review Solo" \[level=1\]/);
  assert((await buy.boundingBox()).height >= 48);
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  assert(await page.evaluate(() => document.documentElement.scrollWidth === window.innerWidth));
  assert.deepEqual(mock.posts, []);
  await buy.evaluate((el) => { el.click(); el.click(); });
  await page.getByText(/Couldn’t open Stripe/).waitFor();
  assert.equal(new URL(page.url()).origin, origin);
  assert.deepEqual(mock.posts, [["checkout-session", { channel: "web", planCode: "SOLO" }, "owner"]]);
});

test("Solo waits for Core after success, shows cancellation and opens only the Portal", async (t) => {
  const { page, mock, visit, button } = await billingSession(t);
  await visit("?return=success");
  await page.getByText(/waiting for payment confirmation/).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.tagName), "H1");
  assert.equal(await button("Continue to Stripe").count(), 0);
  assert.deepEqual(mock.posts, []);
  Object.assign(mock.account, {
    planCode: "SOLO", canManageBilling: true, cancelAtPeriodEnd: true, currentPeriodEnd: "2027-01-30T05:00:00Z",
  });
  await page.getByText(/switch to Free on 30 January 2027/).waitFor();
  mock.urls = { portalUrl: "https://billing.stripe.com/fixture" };
  await page.route(mock.urls.portalUrl, (route) => route.fulfill({ body: "Sandbox Portal" }));
  await button("Manage subscription").press("Enter");
  await page.waitForURL(mock.urls.portalUrl);
  assert.deepEqual(mock.posts, [["portal-session", { channel: "web" }, "owner"]]);
});

test("Solo recovers from a lost connection and refuses checkout until the profile is reviewed again", async (t) => {
  const { page, mock, visit, button } = await billingSession(t);
  mock.offline = true;
  await visit("?return=cancel");
  await page.getByText(/Check your connection/).waitFor();
  mock.offline = false;
  mock.account.checkoutPending = true;
  mock.account.canManageBilling = true;
  mock.reject = [409, "PROFILE_ENDED"];
  await button("Check again").click();
  await button("Resume checkout").click();
  await page.getByText(/Your account changed/).waitFor();
  assert.equal(await button("Resume checkout").count(), 0);
  mock.account.profileId = "other";
  mock.reject = [409, "CHECKOUT_PENDING"];
  await button("Check again").click();
  await button("Resume checkout").click();
  await page.getByText(/already have a checkout open/).waitFor();
  assert.deepEqual(mock.posts.map((p) => p[2]), ["owner", "other"]);
});

test("Solo treats a missing price and an expired session as unavailable for checkout", async (t) => {
  const { page, mock, visit, button, link } = await billingSession(t);
  mock.plan.checkoutAvailable = false;
  await visit();
  await page.getByText(/checkout is temporarily unavailable/).waitFor();
  assert.equal(await button("Continue to Stripe").count(), 0);
  mock.plan.checkoutAvailable = true;
  mock.reject = [401, "UNAUTHORIZED"];
  await button("Check again").click();
  await button("Continue to Stripe").waitFor();
  mock.denied = [401, "UNAUTHORIZED"];
  await button("Continue to Stripe").click();
  await link("Sign in to continue").waitFor();
  assert.equal(mock.posts.length, 1);
});

const aiCases = [
  ["Invoice drafts", "2 hours", "2 hours", "Add your hourly rate"],
  ["Receipt scanning", "$110.00", "A$110.00", "14 Dec 2026"],
  ["Licence details", "14 Dec 2027", "14 Dec 2027", "A reviewer checks the original."],
  ["Voice to job", "Paddington", "Paddington", "Confirm the address and time."],
  ["Missed calls", "call me back", "Call back", "No booking made."],
];

for (const width of [320, 390, 768, 1440]) {
  test(`AI examples pair the right sample with its draft at ${width}px`, async (t) => {
    const { page, link } = await session(t, width, 844);
    await page.goto(origin);
    await link("See 5 ways AI could help").press("Enter");
    const area = page.locator("#ai-preview");
    await page.locator("#ai-preview:focus").waitFor();
    assert((await area.boundingBox()).y >= 72);
    assert.match(await area.innerText(), /aren’t available yet/);
    const buttons = area.getByRole("button");
    assert.equal(await buttons.count(), 5);
    assert.equal(await buttons.filter({ hasText: "Internal testing" }).count(), 3);
    assert.equal(await buttons.filter({ hasText: "Under consideration" }).count(), 2);
    for (const [i, [name, input, output, hint]] of aiCases.entries()) {
      await focusNext(page);
      const button = buttons.nth(i);
      assert(await button.evaluate((el) => document.activeElement === el));
      assert((await button.innerText()).includes(name));
      assert((await button.boundingBox()).height >= 48);
      if (i !== 0) await page.keyboard.press(i % 2 ? "Enter" : "Space");
      await area.locator('button[aria-expanded="true"]:focus').waitFor();
      const region = area.getByRole("region");
      assert.equal(await region.count(), 1);
      assert.equal(await button.getAttribute("aria-controls"), await region.getAttribute("id"));
      assert.equal(await region.locator("mark").innerText(), input);
      assert.equal(await region.locator("strong").innerText(), output);
      assert((await region.innerText()).includes(hint));
      assert(await region.getByText("Example only").isVisible());
      assert.equal(await region.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.keyboard.press("Space");
    if (width < 1024) {
      await area.locator('[aria-expanded="true"]').waitFor({ state: "detached" });
      await buttons.nth(1).tap();
      await page.setViewportSize({ width: 1200, height: 844 });
      await area.locator('button[aria-controls="ai-receipt"][aria-disabled="true"]').waitFor();
      assert(await area.getByText("A$110.00").isVisible());
    } else {
      assert.equal(await buttons.last().getAttribute("aria-disabled"), "true");
      assert(await area.getByText("Call back", { exact: true }).isVisible());
    }
  });
}

test("AI choices show a pointer across each clickable row", async (t) => {
  const { page } = await session(t, 1440, 900);
  await page.goto(origin + "/#ai-preview");
  const rows = page.locator("button.ai-choice");
  await rows.first().waitFor();
  async function checkCursors(disabledIndex) {
    for (const [index, row] of (await rows.all()).entries()) {
      await row.hover();
      const cursors = await row.evaluate((button) =>
        [button, ...button.querySelectorAll("svg, span")].map((el) => getComputedStyle(el).cursor),
      );
      assert.deepEqual([...new Set(cursors)], [index === disabledIndex ? "default" : "pointer"]);
    }
  }
  await checkCursors(0);
  await rows.nth(1).click();
  await checkCursors(1);
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.locator('button[aria-controls="ai-receipt"][aria-disabled="false"]').waitFor();
  await checkCursors(-1);
});

test("AI examples remain readable without scripts or artwork", async (t) => {
  const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.includes("/images/ai/") ? route.continue() : route.abort();
  });
  await page.goto(origin + "/#ai-preview");
  const area = page.locator("#ai-preview");
  assert.equal(await area.getByRole("button").count(), 0);
  assert.equal(await area.getByRole("region").count(), 5);
  for (const [, input, output] of aiCases) {
    assert(await area.locator("mark").filter({ hasText: input }).isVisible());
    assert(await area.locator("strong").filter({ hasText: output }).isVisible());
  }
});

test("AI pen follows a selection once and stops for reduced motion", async (t) => {
  const { page } = await session(t, 1440, 900);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(origin + "/#ai-preview");
  const area = page.locator("#ai-preview");
  await area.locator('[data-reveal="visible"]').waitFor();
  await area.evaluate((el) => {
    window.traces = [];
    el.addEventListener("animationstart", (event) => {
      if (event.animationName === "ai-trace" && event.target.closest("#ai-receipt")) {
        window.traces.push(event.target.getAttribute("d"));
      }
    });
  });
  await area.getByRole("button", { name: /Receipt scanning/ }).click();
  await page.waitForFunction(() => window.traces.length === 2);
  const traces = await page.evaluate(() => window.traces);
  assert(traces[0]?.startsWith("M") && traces[0] === traces[1]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await area.getByRole("button", { name: /Invoice drafts/ }).click();
  assert.equal(await area.evaluate((el) => el.getAnimations({ subtree: true }).length), 0);
});

test("rapid AI selections keep the last choice and reflow at double text size", async (t) => {
  const { page } = await session(t, 320, 844);
  await page.goto(origin + "/#ai-preview");
  const area = page.locator("#ai-preview");
  await area.locator("button[aria-expanded=true]").waitFor();
  const requests = [];
  page.on("request", (request) => {
    if (!["xhr", "fetch"].includes(request.resourceType())) return;
    // Resizing can expose a Link and trigger Next's own route prefetch.
    const url = new URL(request.url());
    if (url.origin === origin && request.method() === "GET" &&
        request.headers()["next-router-prefetch"] === "1") return;
    requests.push([request.method(), url.pathname]);
  });
  await area.getByRole("button").evaluateAll((buttons) => {
    document.documentElement.style.fontSize = "200%";
    for (const index of [1, 0, 4, 3, 2, 1]) buttons[index].click();
  });
  await area.getByText("A$110.00", { exact: true }).waitFor();
  assert.equal(await area.getByRole("region").count(), 1);
  assert(await area.evaluate((node) => node.scrollWidth <= node.clientWidth));
  assert.deepEqual(requests, []);
});
