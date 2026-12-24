// No runtime caches. Leave API calls, uploads, assets and third-party requests alone.
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate" ||
      new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Reconnect to EdCue</title>
    <style>body{margin:0;background:#fafbf5;color:#103d33;font:17px/1.55 system-ui;display:grid;min-height:100svh;place-items:center}
    main{padding:24px;max-width:26rem}h1{line-height:1.12}button{background:#103d33;color:white;padding:14px 24px;border:none;border-radius:12px;font:inherit}</style>
    <main><strong>EdCue</strong><h1>Check your connection</h1>
    <p>We couldn’t reach EdCue. Reconnect and try again. If you have an exam in progress, its timer keeps running.</p>
    <button onclick="location.reload()">Try again</button></main></html>`,
    {status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}}
  )));
});
