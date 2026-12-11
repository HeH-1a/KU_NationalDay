<?php
/**
 * POST /api/draws/decide {no, decision: "confirm" | "cancel"} — decide the draw waiting in the
 * active event year. Ceremony & ranks (administrators and IT Desk).
 *  - confirm: the winner is announced "Grand prize" (Winners page) and gets the congratulations
 *    message, all in one transaction.
 *  - cancel: kept for older pages; the draw page no longer offers it (an absent winner is handled
 *    by an administrator with Redo the spin for guests, api/draws/redo.php).
 * Either way that Guest ID is not drawn again this year, unless an administrator redoes the spin
 * for them. A draw already decided is refused.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('draws');
    $in = kund_input();
    $no = filter_var($in['no'] ?? null, FILTER_VALIDATE_INT);
    $decision = $in['decision'] ?? '';
    if ($decision !== 'confirm' && $decision !== 'cancel') {
        kund_fail(422, 'invalid', 'This request is not valid.');
    }
    $year = kund_require_active_year();
    return kund_tx(function () use ($me, $no, $decision, $year): array {
        $d = is_int($no) ? kund_row('SELECT * FROM draws WHERE event_year = ? AND draw_no = ? FOR UPDATE', [$year, $no]) : null;
        if (!$d) {
            kund_fail(404, 'not_found', 'That draw was not found.');
        }
        if ($d['status'] !== 'pending') {
            kund_fail(409, 'decided', 'This draw has already been decided.');
        }
        $status = $decision === 'confirm' ? 'confirmed' : 'cancelled';
        kund_exec('UPDATE draws SET status = ?, decided_by = ?, decided_at = NOW() WHERE id = ?', [$status, $me['id'], $d['id']]);
        if ($status === 'confirmed') {
            kund_exec('INSERT INTO winners (event_year, guest_id, draw_id, prize, announced_by) VALUES (?, ?, ?, ?, ?)',
                [$year, $d['guest_id'], $d['id'], KUND_GRAND_PRIZE, $me['id']]);
            $winner = (int) kund_db()->lastInsertId();
            kund_exec("INSERT INTO notifications (guest_id, type, event_year, winner_id) VALUES (?, 'grand', ?, ?)", [$d['guest_id'], $year, $winner]);
        }
        kund_audit($status === 'confirmed' ? 'draw.finalized' : 'draw.cancelled', 'G-' . $d['guest_id'], ['draw' => (int) $d['draw_no']]);
        return ['ok' => true] + kund_draw_state($year);
    });
});
