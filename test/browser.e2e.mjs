import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";

test("the built preview keeps the private draft local across locale and menu changes", async (t) => {
  const server = await preview({
    configFile: false,
    preview: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const origin = "http://127.0.0.1:" + server.httpServer.address().port;
  const unexpected = [];
  await page.route("**/*", (route) => {
    const request = route.request();
    if (new URL(request.url()).origin === origin && request.method() === "GET" &&
        !["fetch", "xhr"].includes(request.resourceType())) return route.continue();
    unexpected.push(request.resourceType());
    return route.abort();
  });
  await page.addInitScript(() => { window.print = () => { window.printRequested = true; }; });
  await page.goto(origin + "/?lang=de-DE");
  const menu = page.locator(".menu-toggle");
  await menu.click();
  await page.locator('nav a[href="#private-report"]').click();
  assert.equal(await menu.getAttribute("aria-expanded"), "false");
  assert.equal(await page.locator("html").getAttribute("lang"), "de-DE");
  const form = page.locator('[aria-labelledby="private-report"] form');
  const facts = "Private synthetic narrative";
  await form.locator("textarea").first().fill(facts);
  await page.locator("header select").selectOption("ar");
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  await form.locator("button").click();
  assert.equal(await page.evaluate(() => window.printRequested), true);
  await page.emulateMedia({ media: "print" });
  const draft = page.locator(".print-draft");
  assert.equal(await draft.getAttribute("lang"), "es");
  assert.equal(await draft.isVisible(), true);
  assert.ok((await draft.innerText()).includes(facts));
  assert.equal(await menu.isVisible(), false);
  assert.deepEqual(unexpected, []);
  assert.equal(page.url().includes("Private"), false);
  await page.reload();
  assert.equal(await form.locator("textarea").first().inputValue(), "");
});
