/**
 * dev-server.js — tiny local web server for developing KU National Day.
 *
 * Run it with Ctrl+F5 in VS Code (see .vscode/launch.json), or:
 *     node tools/dev-server.js
 *
 * - Serves the project folder at http://127.0.0.1:5500 (this computer only).
 * - If port 5500 is busy (for example Live Server is running), it uses the next free port.
 * - Never serves private folders (.git, .vscode, .claude, storage, tools, server) or dotfiles.
 * - No dependencies: plain Node.js.
 */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const HOST = "127.0.0.1";
const FIRST_PORT = Number(process.env.PORT) || 5500;
const MAX_TRIES = 20;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".md": "text/plain; charset=utf-8"
};

function send(res, status, body, type) {
  res.writeHead(status, { "Content-Type": type || "text/plain; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

function handler(req, res) {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
  } catch (e) {
    return send(res, 400, "Bad request");
  }
  if (urlPath.endsWith("/")) urlPath += "index.html";

  // Never serve private or internal folders/files (same list as server/router.php)
  if (/^\/(\.git|\.vscode|\.claude|\.env|storage|tools|server)(\/|$)/i.test(urlPath) || /\/\.[^/]+/.test(urlPath)) {
    return send(res, 403, "Forbidden");
  }

  // Stay inside the project folder
  const filePath = path.resolve(ROOT, "." + urlPath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) return send(res, 403, "Forbidden");

  fs.readFile(filePath, (err, data) => {
    if (err) {
      // Show the site's own 404 page for missing pages
      if (path.extname(filePath) === ".html" || !path.extname(filePath)) {
        return fs.readFile(path.join(ROOT, "pages/public/not-found.html"), (e2, page) =>
          // Its relative paths (../../) become root paths (/) so it works at any URL depth
          e2 ? send(res, 404, "Not found") : send(res, 404, page.toString().split("../../").join("/"), TYPES[".html"]));
      }
      return send(res, 404, "Not found");
    }
    send(res, 200, data, TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream");
  });
}

function start(port, triesLeft) {
  const server = http.createServer(handler);
  server.once("error", (err) => {
    if (err.code === "EADDRINUSE" && triesLeft > 0) {
      console.log(`Port ${port} is busy, trying ${port + 1}…`);
      start(port + 1, triesLeft - 1);
    } else {
      console.error(`Could not start the server: ${err.message}`);
      process.exit(1);
    }
  });
  server.listen(port, HOST, () => {
    // VS Code watches for this line and opens the browser (serverReadyAction in launch.json)
    console.log(`KU National Day is running at http://${HOST}:${port}/index.html`);
    console.log("Stop it with Shift+F5 in VS Code, or Ctrl+C in a terminal.");
  });
}

start(FIRST_PORT, MAX_TRIES);
