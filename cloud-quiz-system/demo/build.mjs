import { build, normalizePath } from "vite";
import path from "node:path";

// A second entry uses the real UI with a memory-only adapter. Firebase and camera
// modules must never be bundled into this deliberately unauthenticated workspace.
export async function buildDemo() {
  const sandbox = {
    name: "cloudquiz-sample-data",
    enforce: "pre",
    resolveId(id) {
      if (
        /(?:^firebase\/(?:app|auth|firestore)|\/(?:firebase\/firebase|context\/AuthContext|utils\/aiMonitoring|services\/api)|^\.\/api)$/.test(
          id,
        )
      )
        return normalizePath(path.resolve("demo/store.jsx"));
    },
    transform(code, id) {
      if (id.endsWith("/Workspace.jsx"))
        return code.replace(
          "Allow camera access for exam monitoring.",
          "Practice only. Camera and monitoring are off.",
        );
      if (id.endsWith("/StudentDashboard.jsx"))
        return code.replaceAll("Camera required", "Practice demo");
      if (id.endsWith("/Accounts.jsx"))
        return code
          .replace("Verification email sent.", "Practice account added. No email was sent.")
          .replace(
            "Teachers must verify their email. Share the temporary password privately.",
            "Only fictional records are created. Use a sample password.",
          );
    },
    generateBundle(_, output) {
      for (const chunk of Object.values(output))
        if (
          chunk.type === "chunk" &&
          Object.keys(chunk.modules).some(
            (id) =>
              /node_modules\/(?:@firebase|firebase|@tensorflow)\//.test(id) ||
              id.endsWith("/services/api.js"),
          )
        )
          this.error("Live services imported into the demo.");
    },
  };
  const result = await build({
    configFile: false,
    mode: "demo",
    logLevel: "error",
    plugins: [sandbox],
    publicDir: false,
    esbuild: { jsx: "automatic" },
    build: {
      cssCodeSplit: false,
      write: false,
      rollupOptions: { input: "demo/main.jsx", output: { format: "iife", inlineDynamicImports: true } },
    },
  });
  const css = result.output.find((r) => r.fileName.endsWith("css")).source;
  const js = result.output.find((r) => r.type === "chunk").code;
  return (
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="connect-src &#39;none&#39;; form-action &#39;none&#39;"><title>CloudQuiz · Practice workspace</title><style>' +
    css +
    '</style><div id="root"></div><script>' +
    js.replaceAll("</script", "<\\/script") +
    "</script></html>"
  );
}
export function demoPlugin() {
  return {
    name: "cloudquiz-demo",
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: "demo/index.html", source: await buildDemo() });
    },
    configureServer(server) {
      server.middlewares.use("/demo/index.html", async (req, res, next) => {
        try {
          res.setHeader("Content-Type", "text/html");
          res.end(await buildDemo());
        } catch (e) {
          next(e);
        }
      });
    },
  };
}
