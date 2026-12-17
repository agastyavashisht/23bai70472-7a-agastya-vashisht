import test from "node:test";
import assert from "node:assert/strict";
import { frontendOrigins } from "../backend/frontendOrigins.js";

const production = "https://cloud-quiz-systemmm.vercel.app";
const service = { RENDER_EXTERNAL_HOSTNAME: "cloud-quiz-n0m0.onrender.com" };

test("EdCue accepts its exact production origin alongside configured frontends", () => {
  const other = "https://example.edu";
  assert.deepEqual(frontendOrigins({ ...service, FRONTEND_URL: other }), [other, production]);
  assert.deepEqual(frontendOrigins({ ...service, FRONTEND_URL: ` ${production}/, ${production} ` }), [production]);
  assert.deepEqual(frontendOrigins(service), [production]);
});

test("another deployment keeps its own origin list", () => {
  assert.deepEqual(frontendOrigins({
    RENDER_EXTERNAL_HOSTNAME: "other.onrender.com",
    FRONTEND_URL: "https://a.example/, https://b.example",
  }), ["https://a.example", "https://b.example"]);
});
