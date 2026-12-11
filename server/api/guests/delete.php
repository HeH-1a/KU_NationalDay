<?php
/**
 * POST /api/guests/delete {id} — delete a guest who has nothing recorded (no game results,
 * check-ins in earlier years, attendance years, award, prize, draw, photo, consent, family members
 * or messages). This year's check-in (made by registering) is deleted with them, and an online
 * application stays on record without its link. Otherwise it is refused with the list of what is
 * recorded: deactivate them instead.
 * The Guest ID is never given to anyone else. People section (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('guests');
    $in = kund_input();
    $id = kund_guest_num($in['id'] ?? null);
    kund_tx(function () use ($id): void {
        $g = $id ? kund_row('SELECT id, name FROM guests WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$g) {
            kund_fail(404, 'not_found', 'Guest not found.');
        }
        $links = kund_guest_links($id);
        if ($links) {
            kund_fail(409, 'has_records', "This guest has records and can't be deleted. Deactivate them instead.", ['links' => $links]);
        }
        try {
            // Rows with no results or award: at most this year's check-in, made by registering
            kund_exec('DELETE FROM participation WHERE guest_id = ? AND games_played = 0 AND award_collected_at IS NULL', [$id]);
            // An online application stays on record (Registrations) without its link to the deleted guest
            kund_exec('UPDATE registrations SET guest_id = NULL WHERE guest_id = ?', [$id]);
            kund_exec('UPDATE registration_family SET guest_id = NULL WHERE guest_id = ?', [$id]);
            kund_exec('DELETE FROM guests WHERE id = ?', [$id]);
        } catch (PDOException $e) {
            if ($e->getCode() === '23000') {           // a record the list missed: the database refuses
                kund_fail(409, 'has_records', "This guest has records and can't be deleted. Deactivate them instead.", ['links' => []]);
            }
            throw $e;
        }
        kund_audit('guest.deleted', 'G-' . $id, ['name' => $g['name']]);
    });
    return ['ok' => true];
});
