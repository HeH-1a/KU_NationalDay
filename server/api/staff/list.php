<?php
/** GET /api/staff/list — every staff account (Team page). Administrators only. */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $me = kund_require_area('system');
    return ['staff' => kund_staff_list(), 'me' => 'S-' . $me['id']];
});
