<?php
/**
 * GET /api/me/home — the signed-in guest's own portal data (My pass, Rewards, Profile):
 * name, Guest ID, contact details, the National Days attended (check-ins and years added by an
 * administrator) with the rank thresholds, family members, whether they are checked in this year,
 * and their grand prizes (confirmed draws, every year). Only their own data.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $me = kund_require_guest(true);
    $id = (int) $me['id'];
    $g = kund_row('SELECT id, name, phone, email FROM guests WHERE id = ?', [$id]);
    $years = [];
    foreach (kund_attended_years($id) as $y => $how) {
        $years[] = ['year' => $y, 'checkIn' => $how === 'checkin'];
    }
    $q = kund_db()->prepare('SELECT id, name FROM guests WHERE parent_id = ? ORDER BY id');
    $q->execute([$id]);
    $family = array_map(fn ($k) => ['id' => 'G-' . $k['id'], 'name' => $k['name']], $q->fetchAll());
    $q = kund_db()->prepare("SELECT event_year, decided_at FROM draws WHERE guest_id = ? AND status = 'confirmed' ORDER BY decided_at DESC");
    $q->execute([$id]);
    $prizes = array_map(fn ($d) => ['year' => (int) $d['event_year'], 'at' => kund_iso($d['decided_at'])], $q->fetchAll());
    $active = kund_active_year();
    return [
        'guest' => ['id' => 'G-' . $id, 'name' => $g['name'], 'phone' => $g['phone'] ?? '', 'email' => $g['email'] ?? ''],
        'year' => $active,
        'checkedIn' => (bool) kund_row('SELECT 1 FROM participation WHERE guest_id = ? AND event_year = ? AND checked_in_at IS NOT NULL', [$id, $active]),
        'years' => $years,
        'thresholds' => kund_rank_thresholds(),
        'family' => $family,
        'prizes' => $prizes,
    ];
});
