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
 *  - Runs .php files when they exist (for the backend added in later phases).
 *  - Blocks private folders (.git, .vscode, .claude, storage, tools, server internals).
 *  - Shows the site's own 404 page for missing pages.
 *
 * Development only. In production, Apache/Nginx would do this job.
 */

declare(strict_types=1);

$root = realpath(__DIR__ . '/..');
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');

// "/" and folder URLs → their index.html
if (substr($path, -1) === '/') {
    $path .= 'index.html';
}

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

// Everything else: let the built-in server send the file with the right content type
return false;
