import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import ts from "typescript";

// Compile the server action using the project's compiler. This strips its
// type-only reference to the React form without importing client code.
const source = readFileSync(new URL("../app/contribute/_actions/contribute.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ESNext, module: ts.ModuleKind.ESNext },
});
const { contributeAction } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

const contribution = {
  name: "Synthetic wiki page",
  content: "A synthetic contribution for the test.",
  credit: "Synthetic contributor",
  images: [],
};

for (const status of [200, 201, 204, 299]) {
  test(`accepts an HTTP ${status} response`, async (t) => {
    const fetch = t.mock.method(globalThis, "fetch", async () => new Response(null, { status }));
    assert.deepEqual(await contributeAction(contribution), { type: "success" });
    assert.equal(fetch.mock.callCount(), 1);
  });
}

for (const status of [300, 304, 400, 403, 429, 500, 503]) {
  test(`reports HTTP ${status} as an error rather than a successful submission`, async (t) => {
    let requestedUrl;
    const fetch = t.mock.method(globalThis, "fetch", async (url) => {
      requestedUrl = url;
      return new Response(null, { status });
    });
    const result = await contributeAction(contribution);
    assert.equal(result.type, "error");
    assert.equal(result.submitUrl, requestedUrl);
    assert.equal(fetch.mock.callCount(), 1);
  });
}

test("preserves the manual retry link on a network failure", async (t) => {
  let requestedUrl;
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    requestedUrl = url;
    throw new TypeError("Synthetic network failure");
  });
  assert.deepEqual(await contributeAction(contribution), { type: "error", submitUrl: requestedUrl });
  assert.equal(fetch.mock.callCount(), 1);
});

test("a contributor can retry after a failed response", async (t) => {
  let attempts = 0;
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    new Response(null, { status: ++attempts === 1 ? 503 : 200 }),
  );
  assert.equal((await contributeAction(contribution)).type, "error");
  assert.deepEqual(await contributeAction(contribution), { type: "success" });
  assert.equal(fetch.mock.callCount(), 2);
});
