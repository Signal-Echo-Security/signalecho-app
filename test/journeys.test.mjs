import { afterEach, expect, test, vi } from "vitest";

let act;
let root;

async function render({ live = false, path = "/", fetch = vi.fn(), missingDirection = false } = {}) {
  vi.resetModules();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("fetch", fetch);
  vi.stubEnv("VITE_SIGNAL_ECHO_COMMUNITY_LIVE", String(live));
  vi.stubGlobal("requestAnimationFrame", (fn) => fn());
  vi.doMock("react-dom/client", async (original) => {
    const client = await original();
    return { createRoot: (node) => (root = client.createRoot(node)) };
  });
  if (missingDirection) {
    vi.doMock("@signalecho/contracts", async (original) => {
      const contracts = await original();
      return { ...contracts, locales: contracts.locales.filter(({ code }) => code !== "es-ES") };
    });
  }
  ({ act } = await import("react"));
  window.history.replaceState(null, "", path);
  document.body.innerHTML = '<div id="root"></div>';
  await act(async () => { await import("../src/main.tsx"); });
  return fetch;
}

afterEach(async () => {
  if (root) await act(async () => root.unmount());
  root = undefined;
  vi.doUnmock("@signalecho/contracts");
  vi.doUnmock("react-dom/client");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  document.body.replaceChildren();
});

const get = (selector) => document.querySelector(selector);
const change = (element, value) => act(async () => {
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value");
  descriptor.set.call(element, value);
  element.dispatchEvent(new Event(element.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
});
const submit = (form) => act(async () => {
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
});
const click = (node) => act(async () => node.click());
const locale = () => get("header select");
const panel = '[aria-labelledby="community-submit"]';
const status = () => get(panel + ' [role="status"]').textContent;
const summary = "A fake parcel notice asked for another fee.";
const alert = {
  id: "b44b0087-aa1e-4f98-b5a8-a56cd505c059",
  kind: "delivery", summary, publishedAt: "2026-01-21T12:00:00Z",
};

test("loading without the app container leaves the host document intact", async () => {
  vi.resetModules();
  document.body.innerHTML = "<main>Existing content</main>";
  await import("../src/main.tsx");
  expect(document.body.textContent).toBe("Existing content");
});

test("navigation supports keyboard focus, locale changes and missing metadata", async () => {
  await render({ path: "/?lang=es-ES", missingDirection: true });
  expect(document.documentElement.dir).toBe("ltr");
  await change(locale(), "ar");
  expect(document.documentElement.dir).toBe("rtl");
  expect(location.search).toBe("?lang=ar");
  const button = get(".menu-toggle");
  await click(button);
  for (const key of ["Tab", "Escape"]) {
    await act(async () => button.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
  }
  expect(document.activeElement).toBe(button);
  expect(get("nav").hidden).toBe(true);
  await click(button);
  await click(get("nav a"));
  expect(document.activeElement.id).toBe("message-check");
});

test("standalone mode keeps the report and preview submission on the device", async () => {
  const fetch = await render();
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const draft = get('[aria-labelledby="private-report"] form');
  await submit(draft);
  expect(print).not.toHaveBeenCalled();
  await change(draft.querySelector("textarea"), "Private synthetic account");
  expect(get(".print-draft").lang).toBe("es");
  await change(draft.querySelector("input"), "Tuesday");
  await change(draft.querySelectorAll("textarea")[1], "Screenshot");
  expect(get(".print-draft").textContent).toContain("Screenshot");
  await submit(draft);
  expect(print).toHaveBeenCalledOnce();
  const form = get(panel + " form");
  const kind = form.querySelector("select");
  await change(kind, "unknown");
  await change(kind, "delivery");
  await change(form.querySelector("textarea"), summary);
  await submit(form);
  expect(status()).not.toBe("");
  expect(get("#example-delivery-alert code").textContent).not.toContain("Private");
  expect(fetch).not.toHaveBeenCalled();
});

test.each([false, true])("the privacy notice follows language and submission mode (live=%s)", async (live) => {
  const fetch = vi.fn(async () => Response.json([]));
  await render({ live, path: "/?lang=es-ES", fetch });
  const notice = () => get(".prototype-note").textContent;
  expect(notice()).toBe(live
    ? "Prototipo · Tu borrador se queda aquí. Los avisos que envías pasan a revisión."
    : "Prototipo · los datos se quedan en esta página");
  const { prototypeCatalogs } = await import("../src/prototype-catalogs");
  for (const { value } of locale().options) {
    await change(locale(), value);
    const messages = prototypeCatalogs[value];
    expect(messages.connected.trim()).not.toBe("");
    expect(messages.connected).not.toBe(messages.prototype);
    expect(notice()).toBe(live ? messages.connected : messages.prototype);
  }
  if (!live) expect(fetch).not.toHaveBeenCalled();
});

test("a lost acknowledgement keeps the private draft out of both submission attempts", async () => {
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([]))
    .mockRejectedValueOnce(new TypeError("Lost acknowledgement"))
    .mockResolvedValueOnce(new Response(null, { status: 202 }));
  await render({ live: true, fetch });
  const draft = get('[aria-labelledby="private-report"] textarea');
  const form = get(panel + " form");
  const text = form.querySelector("textarea");
  await change(draft, "Private draft for printing");
  await change(text, summary);
  await submit(form);
  expect(text.value).toBe(summary);
  await submit(form);
  expect(fetch).toHaveBeenCalledTimes(3);
  const [, [, first], [, retry]] = fetch.mock.calls;
  expect(JSON.parse(first.body)).toEqual({ id: expect.any(String), kind: "bank", summary });
  expect(retry.body).toBe(first.body);
  expect([first.credentials, retry.credentials]).toEqual(["omit", "omit"]);
  expect(text.value).toBe("");
  expect(draft.value).toBe("Private draft for printing");
});

test("only reviewed alerts are shared, retries reuse the submission ID and omit cookies", async () => {
  const scroll = vi.fn();
  const previous = HTMLElement.prototype.scrollIntoView;
  HTMLElement.prototype.scrollIntoView = scroll;
  const response = Promise.withResolvers();
  const fetch = vi.fn().mockResolvedValueOnce(Response.json([alert]))
    .mockReturnValueOnce(response.promise).mockResolvedValueOnce(new Response(null, { status: 202 }));
  try {
    await render({ live: true, path: "/?lang=es-ES#alert-" + alert.id, fetch });
    expect(scroll).toHaveBeenCalledOnce();
    const shared = new URL(get(".community-alert a").href).searchParams.get("text");
    expect(shared).toBe(location.origin + "/?lang=es-ES#alert-" + alert.id);
    expect(fetch.mock.calls[0][1].credentials).toBe("omit");
    const form = get(panel + " form");
    const text = form.querySelector("textarea");
    await change(text, "Invalid");
    await submit(form);
    expect(fetch).toHaveBeenCalledTimes(1);
    await change(text, summary);
    await submit(form);
    await submit(form);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(text.disabled).toBe(true);
    await act(async () => response.resolve(new Response(null, { status: 503 })));
    expect(text.value).toBe(summary);
    const failed = status();
    await submit(form);
    const [, [url, first], [, retry]] = fetch.mock.calls;
    expect(url).toBe("/v1/community/submissions");
    expect(first.credentials).toBe("omit");
    expect(JSON.parse(first.body)).toEqual({ id: expect.any(String), kind: "bank", summary });
    expect(retry.body).toBe(first.body);
    expect(status()).not.toBe(failed);
    expect(text.value).toBe("");
  } finally {
    HTMLElement.prototype.scrollIntoView = previous;
  }
});

test("failed, aborted and late results cannot replace a newer locale's feed", async () => {
  const delayed = Promise.withResolvers();
  const aborted = Promise.withResolvers();
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockReturnValueOnce(delayed.promise).mockReturnValueOnce(aborted.promise)
    .mockResolvedValueOnce(Response.json([]));
  await render({ live: true, fetch });
  const feed = () => get('[aria-labelledby="community-alerts"] [role="status"]').textContent;
  expect(feed()).not.toBe("");
  for (const next of ["pt-BR", "ar", "de-DE"]) await change(locale(), next);
  expect(fetch.mock.calls[1][1].signal.aborted).toBe(true);
  const empty = feed();
  expect(empty).not.toBe("");
  await act(async () => {
    delayed.resolve(Response.json([alert]));
    aborted.reject(new Error("Cancelled"));
  });
  expect(get(".community-alert")).toBeNull();
  expect(feed()).toBe(empty);
});
