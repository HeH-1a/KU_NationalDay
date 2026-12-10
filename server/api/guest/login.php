<?php
/**
 * POST /api/guest/login {identifier, password} — guest sign-in with a Guest ID, email or
 * mobile number (see server/lib/auth.php). Replies with the guest (id, name,
 * mustChangePassword) and a new CSRF token.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $in = kund_input();
    $guest = kund_guest_sign_in(kund_text($in, 'identifier', 190), is_string($in['password'] ?? null) ? $in['password'] : '');
    return ['guest' => kund_guest_public($guest), 'csrf' => kund_csrf()];
});
