<?php
/** POST /api/guest/logout — ends the guest sign-in on this browser (a staff sign-in stays). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $guest = kund_guest();
    if ($guest) {
        kund_audit('guest.signed_out', 'G-' . $guest['id']);
    }
    unset($_SESSION['guest_id'], $_SESSION['guest_seen'], $_SESSION['guest_pw']);
    kund_session_renew();
    return ['ok' => true, 'csrf' => kund_csrf()];
});
