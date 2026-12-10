<?php
/**
 * POST /api/draws/draw — draw the next grand prize winner of the active event year.
 * Ceremony & ranks (administrators and IT Desk).
 *
 * The server picks the winner at random (random_int) from the entry pool and records it at once
 * as "pending" (closing the page mid-spin keeps it). If a draw is already waiting for a decision
 * (for example another desk drew it), that one is returned instead and nothing new is drawn.
 * Draws are made one at a time: the active year's row is locked while drawing.
 *   → {draw: {no, guest, name, entries, at, status, …}, existing: bool}
 *   → 409 "empty" when nobody is left in the pool.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('draws');
    kund_input();
    return kund_tx(function (): array {
        $year = kund_row('SELECT year FROM event_years WHERE is_active = 1 FOR UPDATE');
        if (!$year) {
            kund_fail(503, 'no_year', 'The system is not available right now. Please try again shortly.');
        }
        $year = (int) $year['year'];
        $one = 'SELECT d.*, g.name, NULL AS decider FROM draws d JOIN guests g ON g.id = d.guest_id WHERE ';
        $waiting = kund_row($one . "d.event_year = ? AND d.status = 'pending' ORDER BY d.draw_no DESC LIMIT 1", [$year]);
        if ($waiting) {
            return ['draw' => kund_draw_out($waiting), 'existing' => true];
        }
        $pool = kund_draw_pool($year, true);
        if (!$pool) {
            kund_fail(409, 'empty', 'No eligible entries are left for the draw.');
        }
        $pick = $pool[random_int(0, count($pool) - 1)];
        $no = (int) kund_row('SELECT COALESCE(MAX(draw_no), 0) + 1 AS n FROM draws WHERE event_year = ?', [$year])['n'];
        $me = kund_staff();
        kund_exec('INSERT INTO draws (event_year, draw_no, guest_id, entries, drawn_by) VALUES (?, ?, ?, ?, ?)',
            [$year, $no, $pick['id'], count($pool), $me['id']]);
        $drawId = (int) kund_db()->lastInsertId();             // read before the activity-log row is added
        kund_audit('draw.drawn', 'G-' . $pick['id'], ['draw' => $no, 'entries' => count($pool)]);
        $row = kund_row($one . 'd.id = ?', [$drawId]);
        return ['draw' => kund_draw_out($row), 'existing' => false];
    });
});
