<?php
/** GET /api/settings/get — event settings, event years (with record counts). Administrators only. */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('system');
    return ['event' => kund_event_settings(), 'years' => kund_years()];
});
