<?php
/** POST /api/staff/logout — ends the staff sign-in on this browser (a guest sign-in stays). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $staff = kund_staff();
    if ($staff) {
        kund_audit('staff.signed_out', 'S-' . $staff['id']);
    }
    unset($_SESSION['staff_id'], $_SESSION['staff_seen'], $_SESSION['staff_since']);
    kund_session_renew();
    return ['ok' => true, 'csrf' => kund_csrf()];
});
