/**
 * php-server.js — starts PHP's built-in web server for this project.
 *
 * Run it with Ctrl+F5 in VS Code ("Run KU National Day (PHP)"), or:
 *     node tools/php-server.js
 *
 * - Serves the project at http://127.0.0.1:8000 (this computer only), using server/router.php.
 * - Applies the project's PHP settings with -d flags, ONLY for this server:
 *   your global php.ini is never edited.
 * - Turns on required extensions that your php.ini leaves off (mbstring, fileinfo, openssl, pdo_mysql).
 * - If port 8000 is busy it uses the next free port.
 * - Use another PHP by setting PHP_BIN, e.g.  set PHP_BIN=C:\xampp\php\php.exe
 */
"use strict";

const { spawn, execFileSync } = require("child_process");
const net = require("net");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const HOST = "127.0.0.1";
const FIRST_PORT = Number(process.env.PORT) || 8000;
const PHP = process.env.PHP_BIN || "php";
const WANTED_EXTENSIONS = ["mbstring", "fileinfo", "gd", "openssl", "pdo_mysql"];

// Development settings (applied to this server only)
const SETTINGS = {
  display_errors: "1",
  display_startup_errors: "1",
  error_reporting: "-1",                       // E_ALL
  log_errors: "1",
  error_log: path.join(ROOT, "storage", "logs", "php-error.log"),
  file_uploads: "1",
  upload_max_filesize: "4M",                   // the site accepts images up to 4 MB
  post_max_size: "8M",
  max_file_uploads: "20",
  "date.timezone": "Asia/Bahrain",
  default_charset: "UTF-8"
};

function loadedModules() {
  try {
    return execFileSync(PHP, ["-m"], { encoding: "utf8" }).toLowerCase().split(/\r?\n/).map((s) => s.trim());
  } catch (err) {
    console.error(`PHP was not found ("${PHP}"). Install PHP 8.1+ or set PHP_BIN to php.exe.`);
    process.exit(1);
  }
}

function isFree(port) {
  return new Promise((resolve) => {
    const tester = net.createServer()
      .once("error", () => resolve(false))
      .once("listening", () => tester.close(() => resolve(true)))
      .listen(port, HOST);
  });
}

async function findPort() {
  for (let port = FIRST_PORT; port < FIRST_PORT + 20; port++) {
    if (await isFree(port)) return port;
    console.log(`Port ${port} is busy, trying ${port + 1}…`);
  }
  console.error("No free port found.");
  process.exit(1);
}

(async () => {
  const modules = loadedModules();
  const args = [];
  WANTED_EXTENSIONS.filter((ext) => !modules.includes(ext)).forEach((ext) => args.push("-d", `extension=${ext}`));
  Object.entries(SETTINGS).forEach(([key, value]) => args.push("-d", `${key}=${value}`));

  const port = await findPort();
  args.push("-S", `${HOST}:${port}`, "-t", ROOT, path.join(ROOT, "server", "router.php"));

  const php = spawn(PHP, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  let announced = false;

  const relay = (chunk) => {
    const text = chunk.toString();
    process.stdout.write(text);
    if (!announced && /Development Server .* started/i.test(text)) {
      announced = true;
      // VS Code watches for this line and opens the browser (serverReadyAction in launch.json)
      console.log(`KU National Day (PHP) is running at http://${HOST}:${port}/index.html`);
      console.log(`PHP check: http://${HOST}:${port}/server/health.php`);
      console.log("Stop it with Shift+F5 in VS Code, or Ctrl+C in a terminal.");
    }
  };
  php.stdout.on("data", relay);
  php.stderr.on("data", relay);
  php.on("exit", (code) => process.exit(code || 0));

  const stop = () => { php.kill(); process.exit(0); };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
})();
