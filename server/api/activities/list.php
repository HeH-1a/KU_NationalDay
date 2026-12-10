<?php
/** GET /api/activities/list — every programme activity, hidden ones too (Event content; administrators). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('activities');
    return ['activities' => kund_activity_list(false)];
});
