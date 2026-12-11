<?php
/**
 * POST /api/draws/redo {guests: ["G-1001", …]} — "Redo the spin": put drawn guests of the active
 * event year back into the grand prize draw. Administrators only (area draws.redo).
 *
 * For each chosen guest, their draw this year is removed whatever its status: a winner loses the
 * win (the "Grand prize" announced for that draw on the Winners page and its congratulations
 * message go too), a draw waiting for a decision is cleared (this is how an absent winner is
 * handled), and an old cancelled draw stops keeping them out. They are back in the entry pool
 * for the next spins. Draw numbers keep counting up (kund_next_draw_no). Each guest is recorded
 * in the activity log (draw number, its status, whether a prize was removed).
 * Everything is done together or not at all.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('draws.redo');
    $in = kund_input();
    $raw = $in['guests'] ?? null;
    if (!is_array($raw) || !array_is_list($raw) || !$raw || count($raw) > 500) {
        kund_fail(422, 'guests', 'Choose at least one guest.');
    }
    $ids = [];
    foreach ($raw as $value) {
        $id = kund_guest_num($value);
        if (!$id) {
            kund_fail(422, 'guests', 'Choose at least one guest.');
        }
        $ids[$id] = true;
    }
    return kund_tx(function () use ($me, $ids): array {
        $year = kund_row('SELECT year FROM event_years WHERE is_active = 1 FOR UPDATE');   // one draw change at a time
        if (!$year) {
            kund_fail(503, 'no_year', 'The system is not available right now. Please try again shortly.');
        }
        $year = (int) $year['year'];
        $draws = [];
        foreach (array_keys($ids) as $id) {
            $d = kund_row('SELECT * FROM draws WHERE event_year = ? AND guest_id = ? FOR UPDATE', [$year, $id]);
            if (!$d) {
                kund_fail(409, 'not_drawn', 'This guest has not been drawn this year:', ['detail' => 'G-' . $id]);
            }
            $draws[] = $d;
        }
        // Keep the numbers already used, so the next draw never reuses one
        $last = kund_next_draw_no($year) - 1;
        $row = kund_row("SELECT value FROM settings WHERE setting_key = 'draw_numbers' FOR UPDATE");
        $used = $row ? (json_decode($row['value'], true) ?: []) : [];
        $used[(string) $year] = $last;
        kund_exec("INSERT INTO settings (setting_key, value, updated_by) VALUES ('draw_numbers', ?, ?)
                   ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)",
            [json_encode($used), $me['id']]);

        foreach ($draws as $d) {
            // The prize announced by this draw goes, with its congratulations message (ON DELETE CASCADE)
            $prizes = kund_exec('DELETE FROM winners WHERE draw_id = ?', [$d['id']]);
            kund_exec('DELETE FROM draws WHERE id = ?', [$d['id']]);
            kund_audit('draw.redone', 'G-' . $d['guest_id'], array_filter([
                'draw' => (int) $d['draw_no'],
                'was' => KUND_DRAW_STATUS[$d['status']] === 'confirm' ? 'winner' : (KUND_DRAW_STATUS[$d['status']] === 'pending' ? 'waiting for a decision' : 'cancelled'),
                'prize removed' => $prizes > 0 ? true : null,
            ]));
        }
        return ['ok' => true, 'returned' => array_map(fn ($d) => 'G-' . $d['guest_id'], $draws)] + kund_draw_state($year);
    });
});
