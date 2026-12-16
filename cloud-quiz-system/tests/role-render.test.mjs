import { createServer } from "vite";
import { sampleServices } from "../demo/build.mjs";
import { renderToString } from "react-dom/server";
import { createElement as h } from "react";
import { MemoryRouter } from "react-router-dom";
import assert from "node:assert/strict";
import test from "node:test";

test("render the owner directory and classroom screens with the correct user and navigation", async (t) => {
  const server = await createServer({
    mode: "demo",
    configFile: false,
    plugins: [sampleServices()],
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
    esbuild: { jsx: "automatic" },
  });
  t.after(() => server.close());
  const { prepareCollege, run, user, openSample, getOpenRoom, returnToHub } =
    await server.ssrLoadModule("/demo/previewData.js");
  const { AuthContext, users } = await server.ssrLoadModule("/demo/store.jsx");
  const { ToastProvider } = await server.ssrLoadModule(
    "/src/context/ToastProvider.jsx",
  );
  const { CollegeClasses } = await server.ssrLoadModule(
    "/src/pages/Workspaces/Institution.jsx",
  );
  await prepareCollege();
  const school = async (id) =>
    (await run(user(id), { action: "home" })).spaces[0];
  const directory = renderToString(
    h(CollegeClasses, { space: await school("owner") }),
  );
  assert.equal((directory.match(/>Teach class/g) || []).length, 1);
  assert.equal((directory.match(/>Manage</g) || []).length, 3);
  const { ExamRow } = await server.ssrLoadModule(
    "/src/pages/Workspaces/ExamOverview.jsx",
  );
  const row = (role, details = {}) =>
    renderToString(
      h(ExamRow, {
        now: 1000,
        item: {
          role,
          title: "Test",
          room: { name: "Math" },
          state: "Open",
          duration: 20,
          ...details,
        },
      }),
    );
  assert.match(row("student"), /Review &amp; start/);
  assert.match(
    row("student", { endsAt: 2000, state: "In progress" }),
    /Resume exam/,
  );
  assert.doesNotMatch(
    row("student", { state: "Roster required" }),
    /Review &amp; start|View report/,
  );
  assert.match(row("teacher", { draft: true }), /Edit draft/);
  assert.match(row("teacher"), /View report/);
  assert.match(row("owner"), /Manage class/);
  assert.doesNotMatch(
    row("owner"),
    /View report|Edit draft|Review &amp; start/,
  );
  const { Trash } = await server.ssrLoadModule(
    "/src/pages/Workspaces/WorkspaceHub.jsx",
  );
  const trash = renderToString(
    h(Trash, {
      items: [
        {
          wid: "a",
          cid: "b",
          name: "Algebra",
          workspace: "North",
          deletedAt: 1000,
        },
        {
          wid: "d",
          name: "South",
          kind: "institute",
          deletedAt: 2000,
          state: "pending",
        },
      ],
    }),
  );
  assert.match(trash, /Restore class Algebra/);
  assert.match(trash, /Restore workspace South/);
  assert.match(trash, /pending/);
  assert.match(renderToString(h(Trash, { items: [] })), /Trash is empty/);
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    value: { getItem: () => null },
    configurable: true,
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  });
  for (const [account, role, name] of [
    ["owner", "Teacher", "Dr. Kavya Rao"],
    ["teacher", "Teacher", "Dr. Mehra"],
    ["student", "Student", "Ananya Patel"],
    ["admin", "Admin", "Arun Jain"],
  ]) {
    const room = (await school(account))?.rooms.find(
      (r) => r.role === role.toLowerCase(),
    );
    if (room) assert.ok(openSample(room, account));
    const profile =
      getOpenRoom()?.profile || users.find((p) => p.id === account);
    const { default: Page } = await server.ssrLoadModule(
      "/src/pages/" + role + "/" + role + "Dashboard.jsx",
    );
    const html = renderToString(
      h(
        MemoryRouter,
        { initialEntries: ["/" + role.toLowerCase()] },
        h(
          AuthContext.Provider,
          {
            value: {
              currentUser: { ...profile, uid: account },
              profile,
              role: profile.role,
              approved: true,
            },
          },
          h(ToastProvider, null, h(Page)),
        ),
      ),
    );
    assert.ok(html.includes(name), account + " name");
    assert.match(html, /class="edcue-mark"/);
    assert.match(html, /alt="EdCue"/);
    assert.doesNotMatch(html, /edcue-lockup|CloudQuiz/);
    assert.ok(
      html.includes('aria-label="' + role + '"'),
      account + " navigation",
    );
    if (room) assert.ok(html.includes(room.name), account + " classroom");
    if (account === "owner") assert.ok(!html.includes("Dr. Mehra"));
    returnToHub();
  }
});
