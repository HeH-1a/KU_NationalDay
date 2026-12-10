<?php
/**
 * POST /api/years/activate {year} — make one event year active and every other year inactive,
 * in one transaction (never two active years, never none). Records of earlier years are kept.
 * Administrators only.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('system');
    $in = kund_input();
    $year = is_int($in['year'] ?? null) ? $in['year'] : (int) (is_string($in['year'] ?? null) ? $in['year'] : 0);
    $previous = kund_tx(function () use ($year): ?int {
        $rows = kund_db()->query('SELECT year, is_active FROM event_years FOR UPDATE')->fetchAll();
        $found = false;
        $previous = null;
        foreach ($rows as $r) {
            $found = $found || (int) $r['year'] === $year;
            if ((int) $r['is_active']) {
                $previous = (int) $r['year'];
            }
        }
        if (!$found) {
            kund_fail(404, 'not_found', "That event year doesn't exist.");
        }
        if ($previous === $year) {
            kund_fail(409, 'already', 'That year is already the active event.');
        }
        kund_exec('UPDATE event_years SET is_active = 0 WHERE is_active = 1');
        kund_exec('UPDATE event_years SET is_active = 1 WHERE year = ?', [$year]);
        kund_audit('event.year_activated', (string) $year, ['previous' => $previous]);
        return $previous;
    });
    return ['ok' => true, 'previous' => $previous, 'years' => kund_years()];
});
