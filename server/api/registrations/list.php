<?php
/**
 * GET /api/registrations/list?year= — every application of one event year (default: the active
 * year), newest first, with their family names. People section (administrators and IT Desk).
 * The page filters by status, type and search text.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('registrations');
    [$year, $readOnly] = kund_view_year();
    $q = kund_db()->prepare(KUND_REG_SELECT . ' WHERE r.event_year = ? ORDER BY r.id DESC');
    $q->execute([$year]);
    $rows = $q->fetchAll();
    $family = kund_reg_family(array_map(fn ($r) => (int) $r['id'], $rows));
    return [
        'year' => $year,
        'readOnly' => $readOnly,
        'registrations' => array_map(fn ($r) => kund_reg_out($r, $family[(int) $r['id']] ?? []), $rows),
    ];
});
