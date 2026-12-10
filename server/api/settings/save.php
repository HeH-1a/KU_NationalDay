<?php
/**
 * POST /api/settings/save {name, date, venue, email, phone, domains, maxGames, wins} — the event
 * settings and the active year's game limits, saved together. Administrators only.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('system');
    $in = kund_input();
    $v = [
        'name' => kund_text($in, 'name', 150), 'date' => kund_text($in, 'date', 10), 'venue' => kund_text($in, 'venue', 150),
        'email' => strtolower(kund_text($in, 'email', 190)), 'phone' => kund_text($in, 'phone', 30), 'domains' => strtolower(kund_text($in, 'domains', 300)),
    ];
    if ($v['name'] === '' || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v['date'], $d) || !checkdate((int) $d[2], (int) $d[3], (int) $d[1])) {
        kund_fail(422, 'required', 'The event name and date are required.');
    }
    if ($v['email'] !== '' && !filter_var($v['email'], FILTER_VALIDATE_EMAIL)) {
        kund_fail(422, 'email', 'Enter a valid email address.');
    }
    $domains = array_values(array_filter(array_map('trim', explode(',', $v['domains'])), 'strlen'));
    $bad = array_filter($domains, fn ($x) => !preg_match('/^[a-z0-9-]+(\.[a-z0-9-]+)+$/', $x));
    if ($bad) {
        kund_fail(422, 'domains', 'Check the email domains:', ['values' => implode(', ', $bad)]);
    }
    $v['domains'] = implode(', ', $domains);
    $max = $in['maxGames'] ?? null;
    $wins = $in['wins'] ?? null;
    $max = is_int($max) || (is_string($max) && ctype_digit($max)) ? (int) $max : 0;
    $wins = is_int($wins) || (is_string($wins) && ctype_digit($wins)) ? (int) $wins : 0;
    if ($max < 1 || $max > 50) {
        kund_fail(422, 'max', 'Maximum games must be a whole number from 1 to 50.');
    }
    if ($wins < 1 || $wins > $max) {
        kund_fail(422, 'wins', "Wins needed can't be more than the maximum games.");
    }

    $gamesChanged = kund_tx(function () use ($v, $max, $wins): bool {
        $year = kund_row('SELECT year, max_games, wins_needed FROM event_years WHERE is_active = 1 FOR UPDATE');
        if (!$year) {
            kund_fail(409, 'no_year', 'There is no active event year.');
        }
        kund_exec("INSERT INTO settings (setting_key, value) VALUES ('event', ?) ON DUPLICATE KEY UPDATE value = VALUES(value)",
            [json_encode($v, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
        kund_audit('settings.updated', null, ['name' => $v['name'], 'date' => $v['date']]);
        $changed = (int) $year['max_games'] !== $max || (int) $year['wins_needed'] !== $wins;
        if ($changed) {
            kund_exec('UPDATE event_years SET max_games = ?, wins_needed = ? WHERE year = ?', [$max, $wins, $year['year']]);
            kund_audit('settings.games', (string) $year['year'], ['max games' => $max, 'wins needed' => $wins]);
        }
        return $changed;
    });
    return ['ok' => true, 'gamesChanged' => $gamesChanged, 'event' => kund_event_settings(), 'games' => ['max' => $max, 'wins' => $wins]];
});
