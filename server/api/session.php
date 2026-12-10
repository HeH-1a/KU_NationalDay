<?php
/**
 * GET /api/session — who is signed in on this browser, the CSRF token for later requests,
 * and the active event year. Pages call it on load to confirm their saved sign-in.
 */
declare(strict_types=1);
require __DIR__ . '/../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $staff = kund_staff();
    $guest = kund_guest();
    return [
        'csrf'  => kund_csrf(),
        'year'  => kund_active_year(),
        'staff' => $staff ? kund_staff_public($staff) : null,
        'guest' => $guest ? kund_guest_public($guest) : null,
    ];
});
