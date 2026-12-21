import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { createElement as h } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { sampleServices } from "../demo/build.mjs";
import { readFileSync } from "node:fs";

test("EdCue lettering is available on account screens and the workspace home button", async (t) => {
  const server = await createServer({
    mode: "demo",
    configFile: false,
    plugins: [sampleServices()],
    server: { middlewareMode: true, ws: false, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: "automatic" },
  });
  t.after(() => server.close());
  const { default: Login } = await server.ssrLoadModule(
    "/demo/PreviewLogin.jsx",
  );
  const { default: Hub } = await server.ssrLoadModule(
    "/src/pages/Workspaces/WorkspaceHub.jsx",
  );
  const source = readFileSync("src/assets/edcue.png");
  assert.equal(source.readUInt32BE(16), 2172);
  assert.equal(source.readUInt32BE(20), 724);
  assert.equal(source[25], 6);
  for (const key of ["window", "localStorage"]) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else delete globalThis[key];
    });
  }
  Object.defineProperty(globalThis, "window", {
    value: { matchMedia: () => ({ matches: false }) },
    configurable: true,
  });
  for (const theme of ["light", "dark"]) {
    Object.defineProperty(globalThis, "localStorage", {
      value: { getItem: () => theme },
      configurable: true,
    });
    for (const signup of [true, false]) {
      const markup = renderToString(
        h(MemoryRouter, null, h(Login, { signup })),
      );
      assert.match(markup, /class="edcue-lockup"/);
      assert.match(markup, /alt="EdCue"/);
      assert.match(markup, theme === "light" ? /cq cq-light/ : /class="cq"/);
      assert.match(markup, /EdCue cloud mascot/);
      assert.match(markup, signup ? /Create your account/ : /Sign in to EdCue/);
      assert.doesNotMatch(markup, /CloudQuiz|edcue-mark/);
    }
    const hub = renderToString(h(Hub, { preview: true, accountId: "test" }));
    assert.match(hub, /aria-label="EdCue home"[^>]*><span class="edcue-lockup"/);
    assert.match(hub, /class="edcue-reverse"/);
    assert.doesNotMatch(hub, /edcue-mark|CloudQuiz/);
  }
});
