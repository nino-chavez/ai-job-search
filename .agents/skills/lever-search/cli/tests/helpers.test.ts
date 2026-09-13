import { expect, test } from "bun:test";
import { MAX_ATTEMPTS, MAX_RETRIES, decodeEntities, fetchJson, htmlToPlain } from "../src/helpers.js";

test("HTML output keeps paragraph and list breaks while removing scripts and comments", () => {
  expect(htmlToPlain("<!-- note --><p>First &amp; second</p><ul><li>One</li><li>Two</li></ul><style>no</style><script>no</script>")).toBe("First & second\n\n- One\n\n- Two");
});

test("invalid numeric entities remain literal instead of breaking a board response", () => {
  expect(decodeEntities("safe &#999999999; text")).toBe("safe &#999999999; text");
});

test("fetch retries transient errors only through the configured maximum", async () => {
  let calls = 0;
  await expect(fetchJson("https://example.test", {
    fetcher: async () => { calls += 1; return { status: 503, json: async () => ({}) }; },
    sleep: async () => {},
    random: () => 0,
  })).rejects.toMatchObject({ code: "RETRY_EXHAUSTED" });
  expect(calls).toBe(MAX_ATTEMPTS);
  expect(calls).toBe(1 + MAX_RETRIES);
  expect(await fetchJson("https://example.test", { fetcher: async () => ({ status: 404, json: async () => ({}) }) })).toBeNull();
});

test("fetch rejects redirects, uses redirect:error, and cancels failed response bodies", async () => {
  let cancelled = 0;
  await expect(fetchJson("https://example.test", {
    fetcher: async (_url, init) => {
      expect(init.redirect).toBe("error");
      return { status: 400, json: async () => ({}), body: { cancel: async () => { cancelled += 1; } } as unknown as ReadableStream<Uint8Array> };
    },
  })).rejects.toMatchObject({ code: "HTTP_ERROR" });
  expect(cancelled).toBe(1);
  await expect(fetchJson("https://example.test", {
    fetcher: async () => ({ status: 200, redirected: true, json: async () => ({}) }),
  })).rejects.toMatchObject({ code: "REDIRECT_NOT_ALLOWED" });
});

test("fetch gives an HTTP request a bounded abort signal", async () => {
  await expect(fetchJson("https://example.test", {
    timeoutMs: 1,
    fetcher: (_url, init) => new Promise((_resolve, reject) => {
      (init.signal as AbortSignal).addEventListener("abort", () => reject(new Error("aborted")));
    }),
  })).rejects.toMatchObject({ code: "REQUEST_FAILED" });
});
