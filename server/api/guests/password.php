<?php
/**
 * POST /api/guests/password {id} — reset an account holder's password: a new temporary password
 * is returned once (saved only as a hash). The guest is signed out on every device and must
 * choose their own password after signing in. Family members have no password (they sign in
 * through the account holder). People section (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('guests');
    $in = kund_input();
    $id = kund_guest_num($in['id'] ?? null);
    $password = kund_temp_password();
    kund_tx(function () use ($id, $password): void {
        $g = $id ? kund_row('SELECT parent_id FROM guests WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$g) {
            kund_fail(404, 'not_found', 'Guest not found.');
        }
        if ($g['parent_id'] !== null) {
            kund_fail(409, 'family', 'Family members sign in through the account holder. Reset the account holder\'s password instead.');
        }
        kund_exec('UPDATE guests SET password_hash = ?, must_change_password = 1 WHERE id = ?', [password_hash($password, PASSWORD_ARGON2ID), $id]);
        kund_audit('guest.password_reset', 'G-' . $id, ['detail' => 'Temporary password issued']);
    });
    return ['password' => $password];
});
