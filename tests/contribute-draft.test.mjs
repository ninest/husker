import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createStore, Provider } from "jotai";

test("the first form render can read a saved draft before effects run", async (t) => {
  const records = [
    { pageTitle: "Synthetic page", content: "A previously saved contribution." },
    { pageTitle: "Another page", content: "An unrelated saved contribution." },
  ];
  const storage = new Map([["contributeFormState", JSON.stringify(records)]]);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
  };

  // Simulate the first client render, when react-hook-form reads its default
  // values. The hook must already see persisted data, not an empty draft.
  const { useContributeFormState } = await import("../app/contribute/use-contribute-form-state.ts");
  const store = createStore();
  let state;
  function Probe() {
    state = useContributeFormState();
    return createElement("p", null, state.getContributeContent("Synthetic page"));
  }
  const render = () => renderToStaticMarkup(createElement(Provider, { store }, createElement(Probe)));

  assert.equal(render(), "<p>A previously saved contribution.</p>");
  assert.equal(state.getContributeContent("Another page"), records[1].content);

  state.deleteContributeFormState("Synthetic page");
  assert.equal(render(), "<p></p>");
  assert.deepEqual(JSON.parse(storage.get("contributeFormState")), [records[1]]);
});

test("reads a later saved snapshot and retains unrelated records on writes", async (t) => {
  const storage = new Map([["contributeFormState", "[]"]]);
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
  };

  const { useContributeFormState } = await import("../app/contribute/use-contribute-form-state.ts");
  const store = createStore();
  let state;
  function Probe() {
    state = useContributeFormState();
    return createElement("p", null, state.getContributeContent("Late page"));
  }
  const render = () => renderToStaticMarkup(createElement(Provider, { store }, createElement(Probe)));

  // Load the module/store before another tab writes a saved draft.
  assert.equal(render(), "<p></p>");
  const unrelated = { pageTitle: "Other page", content: "An unrelated draft." };
  storage.set("contributeFormState", JSON.stringify([
    unrelated,
    { pageTitle: "Late page", content: "A draft from another tab." },
  ]));

  assert.equal(render(), "<p>A draft from another tab.</p>");
  state.saveContributeFormState("Late page", "An edited late draft.");
  assert.deepEqual(JSON.parse(storage.get("contributeFormState")), [
    unrelated,
    { pageTitle: "Late page", content: "An edited late draft." },
  ]);
  state.deleteContributeFormState("Late page");
  assert.deepEqual(JSON.parse(storage.get("contributeFormState")), [unrelated]);
});

test("in-memory draft remains usable when browser storage is unavailable", async (t) => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  t.after(() => {
    if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
    else delete globalThis.window;
  });
  globalThis.window = {};

  const { useContributeFormState } = await import("../app/contribute/use-contribute-form-state.ts");
  const store = createStore();
  let state;
  function Probe() {
    state = useContributeFormState();
    return createElement("p", null, state.getContributeContent("In-memory page"));
  }
  const render = () => renderToStaticMarkup(createElement(Provider, { store }, createElement(Probe)));

  assert.equal(render(), "<p></p>");
  state.saveContributeFormState("In-memory page", "An unsent in-memory draft.");
  assert.equal(render(), "<p>An unsent in-memory draft.</p>");
  state.deleteContributeFormState("In-memory page");
  assert.equal(render(), "<p></p>");
});
