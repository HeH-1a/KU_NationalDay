<?php
/**
 * POST /api/guest/password {current, password} — the signed-in guest changes their password
 * (also the required change after a reset). The new one needs 8+ characters with a letter and
 * a digit, and must differ from the current one.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $in = kund_input();
    $guest = kund_require_guest(true);
    $current = is_string($in['current'] ?? null) ? $in['current'] : '';
    $next = is_string($in['password'] ?? null) ? $in['password'] : '';
    if (!kund_strong_password($next)) {
        kund_fail(422, 'weak', 'The password needs at least 8 characters, with a letter and a digit.');
    }
    if ($next === $current) {
        kund_fail(422, 'same', 'Choose a password that is different from the current one.');
    }
    $ok = kund_tx(function () use ($guest, $current, $next): bool {
        $row = kund_row('SELECT password_hash FROM guests WHERE id = ? FOR UPDATE', [$guest['id']]);
        if (!$row || $row['password_hash'] === null || strlen($current) > 200 || !password_verify($current, $row['password_hash'])) {
            kund_audit('guest.password_change_refused', 'G-' . $guest['id'], ['reason' => 'wrong current password']);
            return false;
        }
        kund_exec('UPDATE guests SET password_hash = ?, must_change_password = 0 WHERE id = ?', [password_hash($next, PASSWORD_ARGON2ID), $guest['id']]);
        kund_audit('guest.password_changed', 'G-' . $guest['id'], ['by' => 'guest']);
        return true;
    });
    if (!$ok) {
        kund_fail(422, 'wrong_current', 'The current password is not correct.');
    }
    kund_session_renew();
    // This session stays signed in; the guest's other sessions end (their fingerprint no longer matches)
    $_SESSION['guest_pw'] = kund_guest_pw_mark(kund_row('SELECT password_hash FROM guests WHERE id = ?', [(int) $guest['id']])['password_hash'] ?? null);
    unset($GLOBALS['kund_current_guest']);
    return ['ok' => true, 'csrf' => kund_csrf()];
});
