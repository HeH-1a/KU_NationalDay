<?php
/**
 * POST /api/staff/password {id, password} — an administrator sets a new password for a staff
 * member. That person is signed out everywhere (their own session stays when it's you), and a
 * sign-in lock is lifted.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('system');
    $in = kund_input();
    $id = kund_staff_id($in['id'] ?? null);
    $password = is_string($in['password'] ?? null) ? $in['password'] : '';
    if (!kund_strong_password($password)) {
        kund_fail(422, 'weak', 'The password needs at least 8 characters, with a letter and a digit.');
    }
    $who = kund_tx(function () use ($id, $password): array {
        $s = $id ? kund_row('SELECT id, name FROM staff WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$s) {
            kund_fail(404, 'not_found', 'That staff member no longer exists.');
        }
        kund_exec('UPDATE staff SET password_hash = ?, password_changed_at = NOW(), failed_attempts = 0, locked_until = NULL WHERE id = ?',
            [password_hash($password, PASSWORD_ARGON2ID), $id]);
        kund_audit('staff.password_set', 'S-' . $id, ['signed out everywhere' => true]);
        return $s;
    });
    if ($id === (int) $me['id']) {
        $_SESSION['staff_since'] = time() + 1;      // keep your own sign-in
    }
    return ['ok' => true, 'name' => $who['name']];
});
