<?php
/**
 * reception.php — the Reception desk (Event desks): find a guest, check them in for the active
 * event year, register walk-ins (with family), recent guests. Used by server/api/reception/*.
 *
 * A check-in is the participation row of the active year (checked_in_at, checked_in_by); it is
 * what puts an account holder in the grand prize draw and counts as a National Day attended.
 * Only active guests can be checked in; family members follow their own active status.
 */

declare(strict_types=1);

/** Guests shown by the desk (the active year's check-in) with the National Days they attended. */
function kund_desk_guests(string $where, array $args, string $order = 'g.id', int $limit = 9): array
{
    $year = (int) kund_active_year();
    $q = kund_db()->prepare(KUND_GUEST_SELECT . ' WHERE ' . $where . ' ORDER BY ' . $order . ' LIMIT ' . $limit);
    $q->execute(array_merge([$year], $args));
    $rows = array_map('kund_guest_out', $q->fetchAll());
    if (!$rows) {
        return [];
    }
    // National Days attended (check-ins and years added by an administrator), for the rank
    $ids = array_map(fn ($g) => kund_guest_num($g['id']), $rows);
    $marks = implode(',', array_fill(0, count($ids), '?'));
    $q = kund_db()->prepare("SELECT guest_id, COUNT(*) AS n FROM (
            SELECT guest_id, event_year AS y FROM participation WHERE checked_in_at IS NOT NULL AND guest_id IN ($marks)
            UNION SELECT guest_id, year FROM guest_attendance WHERE guest_id IN ($marks)) t GROUP BY guest_id");
    $q->execute(array_merge($ids, $ids));
    $count = [];
    foreach ($q->fetchAll() as $r) {
        $count[(int) $r['guest_id']] = (int) $r['n'];
    }
    foreach ($rows as &$g) {
        $g['attended'] = $count[kund_guest_num($g['id'])] ?? 0;
    }
    return $rows;
}

/** Check a guest in for $year (participation row). Returns false when they already were. */
function kund_check_in(int $guestId, int $year, int $staffId): bool
{
    kund_exec('INSERT IGNORE INTO participation (guest_id, event_year) VALUES (?, ?)', [$guestId, $year]);
    return kund_exec('UPDATE participation SET checked_in_at = NOW(), checked_in_by = ? WHERE guest_id = ? AND event_year = ? AND checked_in_at IS NULL',
        [$staffId, $guestId, $year]) === 1;
}
