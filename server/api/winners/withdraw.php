<?php
/**
 * POST /api/winners/withdraw {id: "W-12"} — withdraw an announced prize of the active event year:
 * the guest no longer sees it (its congratulations message goes too). Recorded in the activity
 * log. A grand prize draw stays in the draw history. Ceremony & ranks (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('winners');
    $in = kund_input();
    $id = kund_winner_num($in['id'] ?? null);
    return kund_tx(function () use ($id): array {
        $w = $id ? kund_row('SELECT id, event_year, guest_id, prize FROM winners WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$w) {
            kund_fail(404, 'not_found', 'That announcement was already withdrawn.');
        }
        kund_require_writable_year((int) $w['event_year']);
        kund_exec('DELETE FROM winners WHERE id = ?', [$id]);    // its notification goes with it (ON DELETE CASCADE)
        kund_audit('winner.withdrawn', 'G-' . $w['guest_id'], ['prize' => $w['prize']]);
        return ['winners' => kund_winner_list((int) $w['event_year'])];
    });
});
