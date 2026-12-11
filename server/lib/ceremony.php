<?php
/**
 * ceremony.php — the Ceremony & ranks section: grand prize draws, prize winners and ranks.
 * Used by server/api/draws/*, server/api/winners/* and server/api/ranks/*.
 *
 * Rules (Phase 2 decisions):
 *  - Draw entry pool = account holders checked in for the event year, never drawn that year
 *    (confirmed or cancelled). Family members are not in the draw. A guest deactivated after
 *    check-in stays in.
 *  - The server picks the winner (random_int) and records it at once as "pending"; only one
 *    draw can wait for a decision at a time. Confirming announces "Grand prize" to the winner.
 *  - A prize is free text. Records of a past event year are read-only.
 *  - Rank = number of National Days attended (check-ins and years added by an administrator).
 */

declare(strict_types=1);

const KUND_GRAND_PRIZE = 'Grand prize';
const KUND_DRAW_STATUS = ['pending' => 'pending', 'confirmed' => 'confirm', 'cancelled' => 'cancel'];

/** Account holders in the draw's entry pool for $year: [[id, name], …] in Guest ID order. */
function kund_draw_pool(int $year, bool $lock = false): array
{
    $q = kund_db()->prepare(
        'SELECT g.id, g.name FROM guests g
           JOIN participation p ON p.guest_id = g.id AND p.event_year = ? AND p.checked_in_at IS NOT NULL
          WHERE g.parent_id IS NULL
            AND NOT EXISTS (SELECT 1 FROM draws d WHERE d.event_year = ? AND d.guest_id = g.id)
          ORDER BY g.id' . ($lock ? ' FOR UPDATE' : '')
    );
    $q->execute([$year, $year]);
    return $q->fetchAll();
}

/**
 * The number the next draw of $year gets. Numbers only count up: a draw removed by "Redo the spin"
 * (api/draws/redo.php) keeps its number used, through the 'draw_numbers' setting {year: last}.
 */
function kund_next_draw_no(int $year): int
{
    $max = (int) kund_row('SELECT COALESCE(MAX(draw_no), 0) AS n FROM draws WHERE event_year = ?', [$year])['n'];
    $row = kund_row("SELECT value FROM settings WHERE setting_key = 'draw_numbers'");
    $used = $row ? json_decode($row['value'], true) : [];
    $last = is_array($used) ? (int) ($used[(string) $year] ?? 0) : 0;
    return max($max, $last) + 1;
}

/** One draw row → the shape the draw page uses (status: pending | confirm | cancel). */
function kund_draw_out(array $d): array
{
    return [
        'no' => (int) $d['draw_no'],
        'guest' => 'G-' . $d['guest_id'],
        'name' => $d['name'],
        'entries' => (int) $d['entries'],
        'at' => kund_iso($d['drawn_at']),
        'status' => KUND_DRAW_STATUS[$d['status']],
        'decidedBy' => $d['decider'] ?? '',
    ];
}

/** Everything the draw page shows for $year. */
function kund_draw_state(int $year): array
{
    $q = kund_db()->prepare(
        'SELECT d.*, g.name, s.name AS decider FROM draws d JOIN guests g ON g.id = d.guest_id
           LEFT JOIN staff s ON s.id = d.decided_by WHERE d.event_year = ? ORDER BY d.draw_no DESC'
    );
    $q->execute([$year]);
    $draws = array_map('kund_draw_out', $q->fetchAll());
    $pool = kund_draw_pool($year);
    return [
        'draws' => $draws,
        'pool' => array_map(fn ($g) => ['id' => 'G-' . $g['id'], 'name' => $g['name']], $pool),
        'registered' => (int) kund_db()->query('SELECT COUNT(*) FROM guests')->fetchColumn(),
        'confirmed' => count(array_filter($draws, fn ($d) => $d['status'] === 'confirm')),
        'nextNo' => kund_next_draw_no($year),
    ];
}

/** The prize winners of $year, newest first. */
function kund_winner_list(int $year): array
{
    $q = kund_db()->prepare(
        'SELECT w.id, w.guest_id, g.name, w.prize, w.message, w.announced_at, w.seen_at, w.draw_id
           FROM winners w JOIN guests g ON g.id = w.guest_id WHERE w.event_year = ? ORDER BY w.announced_at DESC, w.id DESC'
    );
    $q->execute([$year]);
    return array_map(fn ($w) => [
        'id' => 'W-' . $w['id'], 'guest' => 'G-' . $w['guest_id'], 'name' => $w['name'], 'prize' => $w['prize'],
        'message' => $w['message'] ?? '', 'at' => kund_iso($w['announced_at']), 'seen' => $w['seen_at'] !== null,
        'draw' => $w['draw_id'] !== null,
    ], $q->fetchAll());
}

/** "W-12" → 12 (0 when it isn't a winner ID). */
function kund_winner_num(mixed $value): int
{
    return is_string($value) && preg_match('/^W-(\d{1,9})$/', $value, $m) ? (int) $m[1] : 0;
}

/** Stop when the year being changed is not the active one (past years are read-only). */
function kund_require_writable_year(int $year): void
{
    if ($year !== kund_active_year()) {
        kund_fail(409, 'past_year', "You're viewing a past event. Its records can't be changed.");
    }
}
