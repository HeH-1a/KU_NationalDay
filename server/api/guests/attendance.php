<?php
/**
 * POST /api/guests/attendance {id, year, action: "add" | "remove"} — the National Days a guest
 * attended (their rank counts them). People section (administrators and IT Desk).
 *  - add: record a year (2000 up to the active year), e.g. one before this system existed.
 *  - remove: a year added by an administrator can be removed. A past year with a check-in
 *    can't be removed. This year's check-in can be undone, but not once game results or an
 *    award are recorded for this year.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('guests');
    $in = kund_input();
    $id = kund_guest_num($in['id'] ?? null);
    $year = filter_var($in['year'] ?? null, FILTER_VALIDATE_INT);
    $action = $in['action'] ?? '';
    $active = kund_require_active_year();
    if (!is_int($year) || $year < 2000 || $year > $active) {
        kund_fail(422, 'year', 'Enter a year from 2000 to the active event year:', ['detail' => (string) $active]);
    }
    if ($action !== 'add' && $action !== 'remove') {
        kund_fail(422, 'invalid', 'This request is not valid.');
    }
    kund_tx(function () use ($me, $id, $year, $action, $active): void {
        if (!$id || !kund_row('SELECT id FROM guests WHERE id = ? FOR UPDATE', [$id])) {
            kund_fail(404, 'not_found', 'Guest not found.');
        }
        $added = kund_row('SELECT year FROM guest_attendance WHERE guest_id = ? AND year = ? FOR UPDATE', [$id, $year]);
        $p = kund_row('SELECT id, checked_in_at, games_played, award_collected_at FROM participation WHERE guest_id = ? AND event_year = ? FOR UPDATE', [$id, $year]);
        $checkedIn = $p && $p['checked_in_at'] !== null;

        if ($action === 'add') {
            if ($added || $checkedIn) {
                kund_fail(409, 'exists', 'This year is already recorded.');
            }
            kund_exec('INSERT INTO guest_attendance (guest_id, year, added_by) VALUES (?, ?, ?)', [$id, $year, $me['id']]);
            kund_audit('attendance.added', 'G-' . $id, ['year' => $year]);
            return;
        }

        if (!$added && !$checkedIn) {
            kund_fail(404, 'missing', 'This year is not recorded.');
        }
        if ($checkedIn && $year !== $active) {
            kund_fail(409, 'fixed', "A year with a check-in record can't be removed.");
        }
        if ($checkedIn && ((int) $p['games_played'] > 0 || $p['award_collected_at'] !== null)) {
            kund_fail(409, 'results', "This year's game results or award are recorded, so the check-in can't be undone.");
        }
        if ($added) {
            kund_exec('DELETE FROM guest_attendance WHERE guest_id = ? AND year = ?', [$id, $year]);
        }
        if ($checkedIn) {
            // Undo this year's check-in; the empty participation row is removed (nothing else is in it)
            kund_exec('DELETE FROM participation WHERE id = ? AND games_played = 0 AND award_collected_at IS NULL', [$p['id']]);
        }
        kund_audit('attendance.removed', 'G-' . $id, array_filter(['year' => $year, 'check-in undone' => $checkedIn ?: null]));
    });
    return ['ok' => true];
});
