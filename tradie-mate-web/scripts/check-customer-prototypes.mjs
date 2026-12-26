// Run against a local production build started with npm run start.
import assert from "node:assert/strict";
import { test } from "node:test";

const origin = "http://127.0.0.1:3000";
const previews = ["/pay", "/home", "/welcome", "/guide"];

for (const route of previews) {
  test(`${route} never exposes a prototype in production`, async () => {
    for (const query of ["", "?preview=sample"]) {
      const response = await fetch(origin + route + query, { redirect: "manual" });
      assert.equal(response.status, 404);
      const html = await response.text();
      assert.match(html, /This page is unavailable/);
      assert.doesNotMatch(html, /Pay invoice \||Your jobs \||Welcome \||Getting started \||\$286\.00|Jake Morgan/);
    }
  });
}

for (const path of ["/", "/for-tradies", "/find", "/match", "/book", "/track/demo-tk-4821", "/sign-in"]) {
  test(`${path} loads without links to prototypes`, async () => {
    const response = await fetch(origin + path, { redirect: "manual" });
    assert.equal(response.status, 200);
    const html = await response.text();
    for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/gi)) {
      const target = new URL(href, origin);
      if (target.origin === origin) {
        assert.ok(!previews.includes(target.pathname.replace(/\/$/, "")), href);
      }
    }
  });
}
