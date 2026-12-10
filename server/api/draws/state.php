<?php
/**
 * GET /api/draws/state?year= — the grand prize draw page: every draw of the event year (newest
 * first, with its decision), the entry pool (Guest IDs and names), the number of registered
 * guests and of confirmed winners. Ceremony & ranks (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('draws');
    [$year, $readOnly] = kund_view_year();
    return ['year' => $year, 'readOnly' => $readOnly] + kund_draw_state((int) $year);
});
