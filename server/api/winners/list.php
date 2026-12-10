<?php
/**
 * GET /api/winners/list?year= — every prize announced in the event year (newest first), with
 * whether the guest has seen it. Ceremony & ranks (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('winners');
    [$year, $readOnly] = kund_view_year();
    return ['year' => $year, 'readOnly' => $readOnly, 'winners' => kund_winner_list((int) $year)];
});
