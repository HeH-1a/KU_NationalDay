<?php
/**
 * http.php — JSON replies, request reading, security headers and error handling for the API.
 *
 * Every API file is one call: kund_run(function () { ...; return [...]; });
 *  - The returned array is sent as JSON (status 200).
 *  - kund_fail(status, code, message) stops with a JSON error: {"error": {"code", "message"}}.
 *    The message is plain English; the page shows it and js/i18n translates it.
 *  - Any other error is logged and answered with a general message (details only in development).
 */

declare(strict_types=1);

final class KundApiError extends RuntimeException
{
    public function __construct(public readonly int $status, public readonly string $kind, string $message, public readonly array $extra = [])
    {
        parent::__construct($message);
    }
}

function kund_fail(int $status, string $kind, string $message, array $extra = []): never
{
    throw new KundApiError($status, $kind, $message, $extra);
}

function kund_is_dev(): bool
{
    return kund_config()['APP_ENV'] === 'development';
}

function kund_is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off')
        || (int) ($_SERVER['SERVER_PORT'] ?? 0) === 443;
}

/**
 * Security headers. Pages get the same Content-Security-Policy as their <meta> tag, plus
 * frame-ancestors 'self' (only possible as a header): no other site may show these pages in a
 * frame (clickjacking); the site itself may.
 * API replies are data only, so they allow nothing at all. HSTS only over HTTPS.
 */
function kund_security_headers(bool $api): void
{
    if (headers_sent()) {
        return;
    }
    header('Content-Security-Policy: ' . ($api
        ? "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
        : "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
          . "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; "
          . "base-uri 'self'; form-action 'self'; frame-ancestors 'self'"));
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: SAMEORIGIN');
    header('Referrer-Policy: same-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    header('Cross-Origin-Opener-Policy: same-origin');
    header('Cross-Origin-Resource-Policy: same-origin');
    if (kund_is_https()) {
        header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
    }
}

function kund_send_json(array $data, int $status = 200): void
{
    if (!headers_sent()) {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store');
    }
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
}

/** The request method, refused unless it is one of $allowed. */
function kund_method(string ...$allowed): string
{
    $method = strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    if (!in_array($method, $allowed, true)) {
        header('Allow: ' . implode(', ', $allowed));
        kund_fail(405, 'method', 'This request is not allowed.');
    }
    return $method;
}

/** The JSON body of a POST request (an object, at most 64 KB). */
function kund_input(): array
{
    $type = strtolower((string) ($_SERVER['CONTENT_TYPE'] ?? ''));
    if (strpos($type, 'application/json') !== 0) {
        kund_fail(415, 'content_type', 'This request is not allowed.');
    }
    $raw = (string) file_get_contents('php://input', false, null, 0, 65537);
    if (strlen($raw) > 65536) {
        kund_fail(413, 'too_large', 'This request is too large.');
    }
    $data = json_decode($raw === '' ? '{}' : $raw, true);
    if (!is_array($data) || array_is_list($data) && $data !== []) {
        kund_fail(400, 'bad_json', 'This request is not valid.');
    }
    return $data;
}

/** A text field from the input: trimmed, at most $max characters (counted as UTF-8). */
function kund_text(array $input, string $key, int $max): string
{
    $value = $input[$key] ?? '';
    if (!is_string($value)) {
        kund_fail(422, 'invalid', 'This request is not valid.');
    }
    $value = trim($value);
    if (preg_match('//u', $value) !== 1 || preg_match('/^.{0,' . $max . '}$/us', $value) !== 1) {
        kund_fail(422, 'too_long', 'Some of the text is too long.');
    }
    return $value;
}

/** Run one API request: headers, session, the request checks, then the handler's JSON reply. */
function kund_run(callable $handler): void
{
    kund_security_headers(true);
    try {
        kund_session_start();
        kund_check_request();
        $result = $handler();
        kund_send_json(is_array($result) ? $result : ['ok' => true]);
    } catch (KundApiError $e) {
        kund_send_json(['error' => array_merge(['code' => $e->kind, 'message' => $e->getMessage()], $e->extra)], $e->status);
    } catch (Throwable $e) {
        error_log('[KU National Day API] ' . get_class($e) . ': ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
        $message = 'Something went wrong. Please try again.';
        kund_send_json(['error' => ['code' => 'server', 'message' => $message] + (kund_is_dev() ? ['detail' => $e->getMessage()] : [])], 500);
    }
}
