<?php
/**
 * bootstrap.php — loaded first by every API file (server/api/…).
 *
 *     require __DIR__ . '/../lib/bootstrap.php';
 *     kund_run(function () { kund_method('GET'); return [...]; });
 *
 * The API is reached at /api/<name> (server/router.php in development); the files themselves
 * are never served directly.
 */

declare(strict_types=1);

require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/http.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/session.php';
require_once __DIR__ . '/audit.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/permissions.php';
require_once __DIR__ . '/system.php';
require_once __DIR__ . '/people.php';
require_once __DIR__ . '/ceremony.php';
require_once __DIR__ . '/reception.php';
require_once __DIR__ . '/gallery.php';
require_once __DIR__ . '/content.php';

ini_set('display_errors', '0');          // errors go to the log, never into a JSON reply
date_default_timezone_set('Asia/Bahrain');
