<?php
/**
 * router.php — request router for PHP's built-in development server.
 *
 * Start (from the project root):
 *     node tools/php-server.js            (recommended: applies the project's PHP settings)
 *     php -S 127.0.0.1:8000 -t . server/router.php
 *
 * What it does:
 *  - Serves the existing static site (HTML, CSS, JS, SVG …) unchanged.
 *  - Sends /api/<name> to the API file server/api/<name>.php (JSON; see server/lib/).
 *  - Runs .php files when they exist.
 *  - Adds the security headers (server/lib/http.php) to every page and file.
 *  - Blocks private folders (.git, .vscode, .claude, storage, tools, server internals).
 *  - Shows the site's own 404 page for missing pages.
 *
 * Development only. In production, Apache/Nginx would do this job.
 */

declare(strict_types=1);

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/lib/http.php';

$root = realpath(__DIR__ . '/..');
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');

// "/" and folder URLs → their index.html
if (substr($path, -1) === '/') {
    $path .= 'index.html';
}

// The API: /api/session, /api/staff/login … → server/api/….php (only names made of letters,
// dashes and one sub-folder, so a request can never reach another file)
if (preg_match('#^/api/([a-z][a-z-]*(?:/[a-z-]+)?)$#', $path, $m)) {
    $api = __DIR__ . '/api/' . $m[1] . '.php';
    if (is_file($api)) {
        chdir(dirname($api));
        require $api;
        return true;
    }
    kund_security_headers(true);
    kund_send_json(['error' => ['code' => 'not_found', 'message' => 'This request is not allowed.']], 404);
    return true;
}

kund_security_headers(false);

// Never expose private or internal folders/files
$blocked = '#^/(\.git|\.vscode|\.claude|\.env|storage|tools|server/(?!health\.php$))#i';
if (preg_match($blocked, $path) || preg_match('#/\.[^/]+#', $path)) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Forbidden';
    return true;
}

$file = realpath($root . $path);

// Missing file, or a path that escapes the project folder.
// Inside the project folder only: "C:\site" must not match "C:\site-other\..."
$inside = $file !== false && ($file === $root || strpos($file, $root . DIRECTORY_SEPARATOR) === 0);
if (!$inside || !is_file($file)) {
    http_response_code(404);
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
    if ($ext === '' || $ext === 'html') {
        // The site's 404 page uses ../../ paths; make them root-based so it works at any URL
        header('Content-Type: text/html; charset=utf-8');
        echo str_replace('../../', '/', (string) file_get_contents($root . '/pages/public/not-found.html'));
    } else {
        header('Content-Type: text/plain; charset=utf-8');
        echo 'Not found';
    }
    return true;
}

// Disable caching while developing so edits show up on refresh
header('Cache-Control: no-store');

// PHP files run as PHP
if (strtolower(pathinfo($file, PATHINFO_EXTENSION)) === 'php') {
    chdir(dirname($file));
    require $file;
    return true;
}

// Everything else is sent here (not handed back to the built-in server, which would drop the
// security headers above). Only known file types; anything else is refused.
$types = [
    'html' => 'text/html; charset=utf-8', 'css' => 'text/css; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'mjs' => 'text/javascript; charset=utf-8',
    'json' => 'application/json; charset=utf-8', 'webmanifest' => 'application/manifest+json', 'txt' => 'text/plain; charset=utf-8',
    'xml' => 'application/xml', 'svg' => 'image/svg+xml', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg',
    'webp' => 'image/webp', 'gif' => 'image/gif', 'ico' => 'image/x-icon', 'avif' => 'image/avif',
    'woff2' => 'font/woff2', 'woff' => 'font/woff', 'ttf' => 'font/ttf', 'pdf' => 'application/pdf',
];
$type = $types[strtolower(pathinfo($file, PATHINFO_EXTENSION))] ?? null;
if ($type === null) {
    http_response_code(403);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Forbidden';
    return true;
}
header('Content-Type: ' . $type);
header('Content-Length: ' . filesize($file));
if (strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'HEAD') {
    readfile($file);
}
return true;
