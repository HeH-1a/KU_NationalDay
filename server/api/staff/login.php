<?php
/**
 * POST /api/staff/login {username, password} — staff sign-in (see server/lib/auth.php).
 * Replies with the staff member (id, name, username, role) and a new CSRF token.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $in = kund_input();
    $staff = kund_staff_sign_in(kund_text($in, 'username', 60), is_string($in['password'] ?? null) ? $in['password'] : '');
    return ['staff' => kund_staff_public($staff), 'csrf' => kund_csrf()];
});
