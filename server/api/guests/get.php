<?php
/**
 * GET /api/guests/get?id=G-1001&year= — one guest for the guest record page: details, the viewed
 * year's check-in, results and award, every National Day attended (check-ins and years added by
 * an administrator), family, grand prize draw status, and what blocks deleting them.
 * People section (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('guests');
    [$year, $readOnly] = kund_view_year();
    $id = kund_guest_num($_GET['id'] ?? null);
    $guest = $id ? kund_guest_one($id, (int) $year) : null;
    if (!$guest) {
        kund_fail(404, 'not_found', 'Guest not found.');
    }
    $active = kund_active_year();

    // Years attended: a check-in (participation) or a year added by an administrator
    $years = [];
    $q = kund_db()->prepare('SELECT event_year AS y, checked_in_at, games_played, games_won, award_collected_at FROM participation WHERE guest_id = ?');
    $q->execute([$id]);
    foreach ($q->fetchAll() as $p) {
        if ($p['checked_in_at'] !== null) {
            $y = (int) $p['y'];
            $years[$y] = ['year' => $y, 'checkIn' => true, 'played' => (int) $p['games_played'], 'won' => (int) $p['games_won'],
                'award' => $p['award_collected_at'] !== null, 'fixed' => $y !== $active];
        }
    }
    $q = kund_db()->prepare('SELECT year FROM guest_attendance WHERE guest_id = ?');
    $q->execute([$id]);
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $y) {
        $y = (int) $y;
        $years[$y] ??= ['year' => $y, 'checkIn' => false, 'played' => 0, 'won' => 0, 'award' => false, 'fixed' => false];
    }
    krsort($years);

    // Family: the account holder (for a family member) and the family members (for a holder)
    $family = [];
    if ($guest['parent']) {
        $p = kund_row('SELECT id, name FROM guests WHERE id = ?', [kund_guest_num($guest['parent'])]);
        if ($p) {
            $family[] = ['id' => 'G-' . $p['id'], 'name' => $p['name'], 'role' => 'holder'];
        }
    }
    $q = kund_db()->prepare('SELECT id, name FROM guests WHERE parent_id = ? ORDER BY id');
    $q->execute([$id]);
    foreach ($q->fetchAll() as $k) {
        $family[] = ['id' => 'G-' . $k['id'], 'name' => $k['name'], 'role' => 'member'];
    }

    $games = kund_row('SELECT max_games, wins_needed FROM event_years WHERE year = ?', [$year]);
    return [
        'year' => $year,
        'activeYear' => $active,
        'readOnly' => $readOnly,
        'guest' => $guest,
        'years' => array_values($years),
        'family' => $family,
        'drawn' => (bool) kund_row('SELECT 1 FROM draws WHERE guest_id = ? AND event_year = ?', [$id, $year]),
        'links' => kund_guest_links($id),
        'thresholds' => kund_rank_thresholds(),
        'games' => $games ? ['max' => (int) $games['max_games'], 'wins' => (int) $games['wins_needed']] : ['max' => 6, 'wins' => 4],
    ];
});
