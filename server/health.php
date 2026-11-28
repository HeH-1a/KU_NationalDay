<?php
/**
 * health.php — development check that PHP is running correctly.
 * Open http://127.0.0.1:8000/server/health.php
 *
 * Read-only: it does not connect to or change any database.
 */

declare(strict_types=1);

$required = ['mbstring', 'fileinfo', 'openssl', 'json', 'pdo', 'pdo_sqlite', 'pdo_mysql'];
$extensions = [];
foreach ($required as $ext) {
    $extensions[$ext] = extension_loaded($ext);
}

$storage = realpath(__DIR__ . '/../storage');

header('Content-Type: application/json; charset=utf-8');
echo json_encode([
    'status'      => in_array(false, $extensions, true) ? 'missing-extensions' : 'ok',
    'php_version' => PHP_VERSION,
    'server'      => PHP_SAPI,
    'extensions'  => $extensions,
    'storage'     => [
        'logs_writable'    => $storage !== false && is_writable($storage . '/logs'),
        'uploads_writable' => $storage !== false && is_writable($storage . '/uploads'),
    ],
    'errors'      => [
        'display_errors' => ini_get('display_errors'),
        'log_errors'     => ini_get('log_errors'),
        'error_log'      => ini_get('error_log') ? 'storage/logs/' . basename((string) ini_get('error_log')) : null,
    ],
    'database'    => 'not configured yet (planned for Phase 2)',
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
