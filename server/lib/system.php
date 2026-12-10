<?php
/**
 * system.php — the System section (administrators only): staff accounts, event settings,
 * event years and the activity log. Used by server/api/staff/*, settings/*, years/*, activity/*.
 */

declare(strict_types=1);

const KUND_EVENT_DEFAULTS = ['name' => '', 'date' => '', 'venue' => '', 'email' => '', 'phone' => '', 'domains' => ''];

/** Every staff account, for the Team page (never the password hash). */
function kund_staff_list(): array
{
    $rows = kund_db()->query(
        'SELECT id, name, username, role, is_active, (locked_until IS NOT NULL AND locked_until > NOW()) AS locked
         FROM staff ORDER BY is_active DESC, role, name'
    )->fetchAll();
    return array_map(fn ($s) => [
        'id' => 'S-' . $s['id'], 'name' => $s['name'], 'username' => $s['username'], 'role' => $s['role'],
        'active' => (bool) $s['is_active'], 'locked' => (bool) $s['locked'],
    ], $rows);
}

/** "S-12" → 12 (or 0 when it isn't a staff ID). */
function kund_staff_id(mixed $value): int
{
    return is_string($value) && preg_match('/^S-(\d{1,9})$/', $value, $m) ? (int) $m[1] : 0;
}

/** The event settings (name, date, venue, email, phone, university email domains). */
function kund_event_settings(): array
{
    $row = kund_row("SELECT value FROM settings WHERE setting_key = 'event'");
    $value = $row ? json_decode($row['value'], true) : null;
    return array_merge(KUND_EVENT_DEFAULTS, is_array($value) ? array_intersect_key($value, KUND_EVENT_DEFAULTS) : []);
}

/** Every event year, newest first, with its record counts (Event settings). */
function kund_years(): array
{
    $db = kund_db();
    $count = function (string $sql) use ($db): array {
        $out = [];
        foreach ($db->query($sql)->fetchAll() as $r) {
            $out[(int) $r['y']] = (int) $r['n'];
        }
        return $out;
    };
    $c = [
        'registrations' => $count('SELECT event_year AS y, COUNT(*) AS n FROM registrations GROUP BY event_year'),
        'pending'       => $count("SELECT event_year AS y, COUNT(*) AS n FROM registrations WHERE status = 'pending' GROUP BY event_year"),
        'checkIns'      => $count('SELECT event_year AS y, COUNT(*) AS n FROM participation WHERE checked_in_at IS NOT NULL GROUP BY event_year'),
        'results'       => $count('SELECT event_year AS y, COUNT(*) AS n FROM participation WHERE games_played > 0 GROUP BY event_year'),
        'awards'        => $count('SELECT event_year AS y, COUNT(*) AS n FROM participation WHERE award_collected_at IS NOT NULL GROUP BY event_year'),
        'draws'         => $count('SELECT event_year AS y, COUNT(*) AS n FROM draws GROUP BY event_year'),
        'winners'       => $count('SELECT event_year AS y, COUNT(*) AS n FROM winners GROUP BY event_year'),
        'photos'        => $count('SELECT year_label AS y, COUNT(*) AS n FROM guest_photos GROUP BY year_label'),
    ];
    $years = [];
    foreach ($db->query('SELECT year, is_active, max_games, wins_needed FROM event_years ORDER BY year DESC')->fetchAll() as $y) {
        $n = (int) $y['year'];
        $summary = [];
        foreach ($c as $key => $values) {
            $summary[$key] = $values[$n] ?? 0;
        }
        $years[] = ['year' => $n, 'active' => (bool) $y['is_active'], 'games' => ['max' => (int) $y['max_games'], 'wins' => (int) $y['wins_needed']], 'summary' => $summary];
    }
    return $years;
}

/** Audit log details (JSON) as short text: "role: admin · active: no". */
function kund_detail_text(?string $json): string
{
    if ($json === null || $json === '') {
        return '';
    }
    $value = json_decode($json, true);
    if (!is_array($value)) {
        return (string) $value;
    }
    $parts = [];
    foreach ($value as $k => $v) {
        $v = is_bool($v) ? ($v ? 'yes' : 'no') : (is_array($v) ? implode(', ', array_map('strval', $v)) : (string) $v);
        $parts[] = is_int($k) ? $v : $k . ': ' . $v;
    }
    return implode(' · ', $parts);
}
