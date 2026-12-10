<?php
/** POST /api/years/add {year} — add an event year (inactive). Administrators only. */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('system');
    $in = kund_input();
    $year = $in['year'] ?? null;
    $year = is_int($year) || (is_string($year) && preg_match('/^\d{4}$/', $year)) ? (int) $year : 0;
    if ($year < 2000 || $year > 2100) {
        kund_fail(422, 'year', 'Enter a year between 2000 and 2100.');
    }
    kund_tx(function () use ($year): void {
        if (kund_row('SELECT year FROM event_years WHERE year = ? FOR UPDATE', [$year])) {
            kund_fail(409, 'exists', 'That event year already exists.');
        }
        // New years start with the active year's game limits
        $games = kund_row('SELECT max_games, wins_needed FROM event_years WHERE is_active = 1') ?? ['max_games' => 6, 'wins_needed' => 4];
        kund_exec('INSERT INTO event_years (year, is_active, max_games, wins_needed) VALUES (?, 0, ?, ?)', [$year, $games['max_games'], $games['wins_needed']]);
        kund_audit('event.year_added', (string) $year, ['status' => 'inactive']);
    });
    return ['ok' => true, 'years' => kund_years()];
});
