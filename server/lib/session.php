<?php
/**
 * session.php — the sign-in session and protection against forged requests (CSRF).
 *
 * Session cookie: HttpOnly (scripts can't read it), SameSite=Strict (other sites can't send
 * it), Secure over HTTPS, ends when the browser closes. Files are kept in storage/sessions
 * (blocked from the web). A new session ID is given at every sign-in and sign-out.
 *
 * Every request that changes something (POST) must:
 *  1. come from this site (Origin / Sec-Fetch-Site), and
 *  2. carry the session's CSRF token in the X-CSRF-Token header (js/api.js does this),
 *  3. send JSON (Content-Type: application/json), which a plain form on another site can't.
 *
 * Time limits: staff are signed out after 2 hours without activity or 12 hours in all;
 * guests after 12 hours without activity.
 */

declare(strict_types=1);

const KUND_STAFF_IDLE = 7200;     // 2 hours
const KUND_STAFF_MAX  = 43200;    // 12 hours
const KUND_GUEST_IDLE = 43200;    // 12 hours

function kund_session_start(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $dir = kund_root() . '/storage/sessions';
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('storage/sessions could not be created');
    }
    session_save_path($dir);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    ini_set('session.use_trans_sid', '0');
    ini_set('session.gc_maxlifetime', (string) KUND_STAFF_MAX);
    ini_set('session.cache_limiter', '');
    $https = kund_is_https();
    session_name($https ? '__Host-kund' : 'kund');
    session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Strict']);
    session_start();
    if (empty($_SESSION['csrf']) || !is_string($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
}

function kund_csrf(): string
{
    return (string) $_SESSION['csrf'];
}

/** New session ID and CSRF token (at sign-in and sign-out), keeping the rest of the session. */
function kund_session_renew(): void
{
    session_regenerate_id(true);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

/** Requests that change something must come from this site and carry the CSRF token. */
function kund_check_request(): void
{
    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if (in_array($method, ['GET', 'HEAD', 'OPTIONS'], true)) {
        return;
    }
    $site = strtolower((string) ($_SERVER['HTTP_SEC_FETCH_SITE'] ?? ''));
    if ($site !== '' && $site !== 'same-origin') {
        kund_fail(403, 'cross_site', 'This request is not allowed.');
    }
    $origin = (string) ($_SERVER['HTTP_ORIGIN'] ?? '');
    if ($origin !== '') {
        $host = strtolower((string) ($_SERVER['HTTP_HOST'] ?? ''));
        $expected = (kund_is_https() ? 'https://' : 'http://') . $host;
        if (strtolower($origin) !== $expected) {
            kund_fail(403, 'cross_site', 'This request is not allowed.');
        }
    }
    $token = (string) ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
    if ($token === '' || !hash_equals(kund_csrf(), $token)) {
        kund_fail(403, 'csrf', 'Your session has expired. Please try again.');
    }
}
