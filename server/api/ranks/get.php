<?php
/**
 * GET /api/ranks/get — Ranks & attendance: the rank thresholds (National Days attended for
 * Silver, Gold, Platinum, Crystal), attendance per year (check-ins and years added by an
 * administrator) and every guest with the years they attended. Ceremony & ranks
 * (administrators and IT Desk). The page works out each rank from the thresholds.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('settings.ranks');
    $db = kund_db();
    $attended = [];                                 // guest id → [year => 'checkin' | 'admin']
    foreach ($db->query('SELECT guest_id, event_year FROM participation WHERE checked_in_at IS NOT NULL')->fetchAll() as $r) {
        $attended[(int) $r['guest_id']][(int) $r['event_year']] = 'checkin';
    }
    foreach ($db->query('SELECT guest_id, year FROM guest_attendance')->fetchAll() as $r) {
        $attended[(int) $r['guest_id']][(int) $r['year']] ??= 'admin';
    }
    $years = [];
    foreach ($attended as $list) {
        foreach ($list as $y => $how) {
            $years[$y] ??= ['year' => $y, 'checkins' => 0, 'admin' => 0];
            $years[$y][$how === 'checkin' ? 'checkins' : 'admin']++;
        }
    }
    krsort($years);
    $guests = [];
    foreach ($db->query('SELECT id, name, is_active FROM guests ORDER BY id')->fetchAll() as $g) {
        $list = array_keys($attended[(int) $g['id']] ?? []);
        sort($list);
        $guests[] = ['id' => 'G-' . $g['id'], 'name' => $g['name'], 'active' => (bool) $g['is_active'], 'attendance' => $list];
    }
    return ['thresholds' => kund_rank_thresholds(), 'years' => array_values($years), 'guests' => $guests];
});
