<?php
/**
 * GET /api/dashboard/summary?year= — the staff Dashboard for one event year (default: the active
 * year): guest totals, check-ins, results, awards, confirmed grand prize winners, registration
 * statistics by category (with families and people still waiting for approval), check-ins per
 * hour on the day (16:00–23:00) and the latest 4 activity log entries. Overview (administrators
 * and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('dashboard');
    [$year, $readOnly] = kund_view_year();
    $year = (int) $year;
    $db = kund_db();
    $one = function (string $sql, array $args = []) use ($db): int {
        $q = $db->prepare($sql);
        $q->execute($args);
        return (int) $q->fetchColumn();
    };
    $wins = $one('SELECT wins_needed FROM event_years WHERE year = ?', [$year]) ?: 4;

    $cats = [];
    foreach (KUND_CATEGORIES as $c) {
        $cats[$c] = [
            'category' => $c,
            'approved' => $one('SELECT COUNT(*) FROM guests WHERE category = ?', [$c]),
            'checked' => $one('SELECT COUNT(*) FROM guests g JOIN participation p ON p.guest_id = g.id AND p.event_year = ? AND p.checked_in_at IS NOT NULL WHERE g.category = ?', [$year, $c]),
            'online' => $one("SELECT COUNT(*) FROM guests WHERE category = ? AND source = 'online'", [$c]),
            'desk' => $one("SELECT COUNT(*) FROM guests WHERE category = ? AND source <> 'online'", [$c]),
            'children' => $one('SELECT COUNT(*) FROM guests WHERE category = ? AND parent_id IS NOT NULL', [$c]),
            'families' => $one('SELECT COUNT(*) FROM guests h WHERE h.category = ? AND h.parent_id IS NULL AND EXISTS (SELECT 1 FROM guests k WHERE k.parent_id = h.id)', [$c]),
            'pending' => $one("SELECT COALESCE(SUM(1 + (SELECT COUNT(*) FROM registration_family f WHERE f.registration_id = r.id)), 0)
                               FROM registrations r WHERE r.type = ? AND r.status = 'pending' AND r.event_year = ?", [$c, $year]),
        ];
    }

    $hours = array_fill_keys(range(16, 23), 0);
    $q = $db->prepare('SELECT HOUR(checked_in_at) AS h, COUNT(*) AS n FROM participation WHERE event_year = ? AND checked_in_at IS NOT NULL GROUP BY HOUR(checked_in_at)');
    $q->execute([$year]);
    foreach ($q->fetchAll() as $r) {
        if (isset($hours[(int) $r['h']])) {
            $hours[(int) $r['h']] = (int) $r['n'];
        }
    }

    $recent = $db->query("SELECT DATE_FORMAT(at, '%Y-%m-%dT%H:%i') AS at, actor_type, actor_name, action, target, detail FROM audit_log ORDER BY id DESC LIMIT 4")->fetchAll();

    return [
        'year' => $year,
        'readOnly' => $readOnly,
        'guests' => $one('SELECT COUNT(*) FROM guests'),
        'active' => $one('SELECT COUNT(*) FROM guests WHERE is_active = 1'),
        'online' => $one("SELECT COUNT(*) FROM guests WHERE source = 'online'"),
        'checkedIn' => $one('SELECT COUNT(*) FROM participation WHERE event_year = ? AND checked_in_at IS NOT NULL', [$year]),
        'results' => $one('SELECT COUNT(*) FROM participation WHERE event_year = ? AND games_played > 0', [$year]),
        'qualified' => $one('SELECT COUNT(*) FROM participation p JOIN guests g ON g.id = p.guest_id WHERE p.event_year = ? AND g.is_active = 1 AND p.games_won >= ?', [$year, $wins]),
        'collected' => $one('SELECT COUNT(*) FROM participation p JOIN guests g ON g.id = p.guest_id WHERE p.event_year = ? AND g.is_active = 1 AND p.games_won >= ? AND p.award_collected_at IS NOT NULL', [$year, $wins]),
        'winners' => $one("SELECT COUNT(*) FROM draws WHERE event_year = ? AND status = 'confirmed'", [$year]),
        'categories' => array_values($cats),
        'hours' => array_map(fn ($h, $n) => ['hour' => $h, 'count' => $n], array_keys($hours), array_values($hours)),
        'recent' => array_map(fn ($r) => [
            'at' => $r['at'], 'actor' => $r['actor_name'] ?? ($r['actor_type'] === 'system' ? 'System' : ''),
            'action' => $r['action'], 'target' => $r['target'] ?? '', 'detail' => kund_detail_text($r['detail']),
        ], $recent),
    ];
});
