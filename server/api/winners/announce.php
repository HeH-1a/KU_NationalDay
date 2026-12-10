<?php
/**
 * POST /api/winners/announce {guest, prize, message, confirm} — announce a prize (free text, up
 * to 150 characters) to a guest in the active event year, with an optional message (up to 300).
 * Ceremony & ranks (administrators and IT Desk).
 *  - Without confirm: only checks (the guest exists, the same prize isn't already announced to
 *    them this year) and returns the guest's name for the confirmation step. Nothing is saved.
 *  - confirm: true: checks again and saves. The guest sees it in their awards.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('winners');
    $in = kund_input();
    $id = kund_guest_num($in['guest'] ?? null);
    $prize = kund_text($in, 'prize', 150);
    $message = kund_text($in, 'message', 300);
    $confirm = ($in['confirm'] ?? false) === true;
    if ($prize === '') {
        kund_fail(422, 'prize', 'Enter the prize.');
    }
    $year = kund_require_active_year();
    return kund_tx(function () use ($me, $id, $prize, $message, $confirm, $year): array {
        $g = $id ? kund_row('SELECT id, name FROM guests WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$g) {
            kund_fail(404, 'no_guest', 'No guest with that Guest ID.');
        }
        $q = kund_db()->prepare('SELECT prize FROM winners WHERE event_year = ? AND guest_id = ?');
        $q->execute([$year, $id]);
        foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $p) {
            if (strtolower(trim($p)) === strtolower($prize)) {
                kund_fail(409, 'duplicate', 'This guest was already announced for this prize:', ['detail' => $g['name']]);
            }
        }
        $guest = ['id' => 'G-' . $g['id'], 'name' => $g['name']];
        if (!$confirm) {
            return ['guest' => $guest, 'saved' => false];
        }
        kund_exec('INSERT INTO winners (event_year, guest_id, prize, message, announced_by) VALUES (?, ?, ?, ?, ?)',
            [$year, $id, $prize, $message ?: null, $me['id']]);
        kund_audit('winner.announced', 'G-' . $id, ['prize' => $prize]);
        return ['guest' => $guest, 'saved' => true, 'winners' => kund_winner_list($year)];
    });
});
