import { fileURLToPath } from "node:url";

const root = new URL("./", import.meta.url);
const port = Number(process.env.PORT ?? 4174);

const assets: Record<string, { file: string; type: string }> = {
  "/": { file: "index.html", type: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", type: "text/html; charset=utf-8" },
  "/styles.css": { file: "styles.css", type: "text/css; charset=utf-8" },
  "/poster.webp": { file: "poster.webp", type: "image/webp" },
  "/logo-color.svg": { file: "../images/logo-color.svg", type: "image/svg+xml" },
  "/npm.svg": { file: "npm.svg", type: "image/svg+xml" },
  "/bun.svg": { file: "bun.svg", type: "image/svg+xml" },
};

Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const asset = assets[pathname];

    if (asset) {
      const file = Bun.file(new URL(asset.file, root));
      return (await file.exists())
        ? new Response(file, { headers: { "Content-Type": asset.type } })
        : new Response("Not found", { status: 404 });
    }

    if (pathname !== "/main.js") {
      return new Response("Not found", { status: 404 });
    }

    try {
      const result = await Bun.build({
        entrypoints: [fileURLToPath(new URL("main.ts", root))],
        format: "esm",
        target: "browser",
      });

      if (!result.success) {
        throw new AggregateError(result.logs, "Failed to bundle demo/main.ts");
      }

      return new Response(await result.outputs[0].text(), {
        headers: { "Content-Type": "text/javascript; charset=utf-8" },
      });
    } catch (error) {
      console.error(error);
      return new Response("Build failed", { status: 500 });
    }
  },
});

console.log(`demo: http://127.0.0.1:${port}`);
