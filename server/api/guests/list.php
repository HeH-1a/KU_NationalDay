<?php
/**
 * GET /api/guests/list?year= — every guest (permanent Guest IDs, from every year) with one event
 * year's check-in, game totals and award (default: the active year). People section
 * (administrators and IT Desk). The page filters by status, category and search text.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('guests');
    [$year, $readOnly] = kund_view_year();
    return ['year' => $year, 'readOnly' => $readOnly, 'guests' => kund_guest_list((int) $year)];
});
