<?php
/**
 * people.php — the People section: online registrations and guests (permanent Guest IDs).
 * Used by server/api/registrations/* and server/api/guests/*.
 *
 * Rules (the same as the staff pages and the Phase 2 decisions):
 *  - A Guest ID ("G-" + number) is permanent and never reused. A returning guest keeps theirs.
 *  - One guest per email address (guests.email is UNIQUE); mobile numbers may repeat (families).
 *  - A family member has their own Guest ID, points to the account holder (one level only),
 *    has no password and signs in through the account holder.
 *  - A guest can be deleted only while nothing is recorded for them; otherwise deactivate.
 *  - Records of a past event year can be read but not changed.
 */

declare(strict_types=1);

const KUND_CATEGORIES = ['student', 'visitor', 'graduate', 'staff'];
const KUND_MAX_FAMILY = 12;
/** Country codes offered on the registration form. */
const KUND_DIAL = ['BH' => '+973', 'SA' => '+966', 'AE' => '+971', 'KW' => '+965', 'QA' => '+974', 'OM' => '+968', 'EG' => '+20', 'IN' => '+91'];

/** "G-1001", "g1001", "1001" → 1001 (0 when it isn't a Guest ID). */
function kund_guest_num(mixed $value): int
{
    return is_string($value) && preg_match('/^g?-?(\d{4,9})$/i', trim($value), $m) ? (int) $m[1] : 0;
}

/** "R-12" → 12 (0 when it isn't an application number). */
function kund_reg_num(mixed $value): int
{
    return is_string($value) && preg_match('/^R-(\d{1,9})$/', $value, $m) ? (int) $m[1] : 0;
}

/** "2026-12-10 11:00:00" → "2026-12-10T11:00" (the format the pages show), or null. */
function kund_iso(?string $at): ?string
{
    return $at === null || $at === '' ? null : substr(str_replace(' ', 'T', $at), 0, 16);
}

/** An email address, lower case; '' when empty. Stops with 422 when it isn't valid. */
function kund_email(array $in, string $key, string $field = 'email'): string
{
    $email = strtolower(kund_text($in, $key, 190));
    if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
        kund_fail(422, $field, 'Enter a valid email address.');
    }
    return $email;
}

/** A mobile number as typed by staff: digits, spaces, +, -, ( ); 6–15 digits. '' when empty. */
function kund_phone(array $in, string $key): string
{
    $phone = preg_replace('/\s+/', ' ', kund_text($in, $key, 30)) ?? '';
    $digits = strlen(preg_replace('/\D/', '', $phone) ?? '');
    if ($phone !== '' && (!preg_match('/^\+?[0-9 ()\-]+$/', $phone) || $digits < 6 || $digits > 15)) {
        kund_fail(422, 'phone', 'Enter a valid mobile number.');
    }
    return $phone;
}

/** Does $email end with one of the university domains (Event settings; subdomains allowed)? */
function kund_university_email(string $email, array $domains): bool
{
    $host = strtolower(substr(strrchr($email, '@') ?: '', 1));
    foreach ($domains as $d) {
        if ($host === $d || str_ends_with($host, '.' . $d)) {
            return true;
        }
    }
    return false;
}

/** The university email domains from Event settings (default ku.edu.bh). */
function kund_university_domains(): array
{
    $list = array_values(array_filter(array_map(fn ($d) => strtolower(trim($d)), explode(',', (string) kund_event_settings()['domains']))));
    return $list ?: ['ku.edu.bh'];
}

/** The last 8 digits of a phone number ('' when it has fewer than 8). */
function kund_phone_key(?string $phone): string
{
    $digits = preg_replace('/\D/', '', (string) $phone) ?? '';
    return strlen($digits) >= 8 ? substr($digits, -8) : '';
}

/**
 * Account holders with the same email or the same mobile number (last 8 digits) — probably
 * the same person, who must keep their permanent Guest ID. $except = a Guest ID to leave out.
 */
function kund_same_contact(string $phone, string $email, int $except = 0): array
{
    $key = kund_phone_key($phone);
    if ($email === '' && $key === '') {
        return [];
    }
    $q = kund_db()->prepare(
        "SELECT id, name, is_active FROM guests
         WHERE parent_id IS NULL AND id <> ? AND ((? <> '' AND email = ?) OR (? <> '' AND phone IS NOT NULL AND RIGHT(REGEXP_REPLACE(phone, '[^0-9]', ''), 8) = ?))
         ORDER BY id LIMIT 10"
    );
    $q->execute([$except, $email, $email, $key, $key]);
    return array_map(fn ($g) => ['id' => 'G-' . $g['id'], 'name' => $g['name'], 'active' => (bool) $g['is_active']], $q->fetchAll());
}

/** The guest using this email address (another guest than $except), or null. */
function kund_email_owner(string $email, int $except = 0): ?array
{
    return $email === '' ? null : kund_row('SELECT id, name FROM guests WHERE email = ? AND id <> ?', [$email, $except]);
}

/** The event year to show: ?year= when it exists, else the active year. → [year, readOnly] */
function kund_view_year(): array
{
    $active = kund_active_year();
    $year = filter_var($_GET['year'] ?? null, FILTER_VALIDATE_INT);
    if ($year && $year !== $active && kund_row('SELECT year FROM event_years WHERE year = ?', [$year])) {
        return [(int) $year, true];
    }
    return [$active, false];
}

/** Stop when there is no active event year (installation not finished). */
function kund_require_active_year(): int
{
    $year = kund_active_year();
    if (!$year) {
        kund_fail(503, 'no_year', 'The system is not available right now. Please try again shortly.');
    }
    return $year;
}

/** A temporary password shown once: 8 letters and digits without look-alikes, with a digit. */
function kund_temp_password(): string
{
    $chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    do {
        $out = '';
        for ($i = 0; $i < 8; $i++) {
            $out .= $chars[random_int(0, strlen($chars) - 1)];
        }
    } while (!preg_match('/\d/', $out) || !preg_match('/[A-Za-z]/', $out));
    return $out;
}

/**
 * Allow at most $max requests per $seconds for a key (stored hashed in login_throttle).
 * Returns false when the limit is reached. Must run inside a transaction.
 */
function kund_rate_ok(string $key, int $max, int $seconds): bool
{
    $hash = hash('sha256', $key);
    $row = kund_row('SELECT failures, TIMESTAMPDIFF(SECOND, updated_at, NOW()) AS age FROM login_throttle WHERE throttle_key = ? FOR UPDATE', [$hash]);
    $count = $row && (int) $row['age'] < $seconds ? (int) $row['failures'] : 0;
    if ($count >= $max) {
        return false;
    }
    // The window starts at the first request: updated_at only moves when the count restarts
    if ($count === 0) {
        kund_exec('INSERT INTO login_throttle (throttle_key, failures, locked_until, updated_at) VALUES (?, 1, NULL, NOW())
                   ON DUPLICATE KEY UPDATE failures = 1, locked_until = NULL, updated_at = NOW()', [$hash]);
    } else {
        kund_exec('UPDATE login_throttle SET failures = failures + 1, updated_at = updated_at WHERE throttle_key = ?', [$hash]);
    }
    return true;
}

/* ---------------------------------------------------------------- guests */

const KUND_GUEST_SELECT = "SELECT g.id, g.name, g.category, g.phone, g.email, g.notes, g.parent_id, g.source, g.is_active,
       g.created_at, p.checked_in_at, cs.name AS checked_in_name, p.games_played, p.games_won,
       p.award_collected_at, aw.name AS award_name,
       (SELECT COUNT(*) FROM guests k WHERE k.parent_id = g.id) AS kids
  FROM guests g
  LEFT JOIN participation p ON p.guest_id = g.id AND p.event_year = ?
  LEFT JOIN staff cs ON cs.id = p.checked_in_by
  LEFT JOIN staff aw ON aw.id = p.award_collected_by";

/** One guest row → the shape the staff pages use (with the viewed year's check-in and results). */
function kund_guest_out(array $g): array
{
    return [
        'id' => 'G-' . $g['id'],
        'name' => $g['name'],
        'category' => $g['category'],
        'phone' => $g['phone'] ?? '',
        'email' => $g['email'] ?? '',
        'notes' => $g['notes'] ?? '',
        'parent' => $g['parent_id'] === null ? null : 'G-' . $g['parent_id'],
        'source' => $g['source'],
        'active' => (bool) $g['is_active'],
        'created' => kund_iso($g['created_at']),
        'checkIn' => $g['checked_in_at'] ? ['at' => kund_iso($g['checked_in_at']), 'by' => $g['checked_in_name'] ?? ''] : null,
        'played' => (int) ($g['games_played'] ?? 0),
        'won' => (int) ($g['games_won'] ?? 0),
        'award' => $g['award_collected_at'] ? ['at' => kund_iso($g['award_collected_at']), 'by' => $g['award_name'] ?? ''] : null,
        'kids' => (int) $g['kids'],
    ];
}

/** Every guest with the given year's check-in and results (Guests page). */
function kund_guest_list(int $year): array
{
    $q = kund_db()->prepare(KUND_GUEST_SELECT . ' ORDER BY g.id');
    $q->execute([$year]);
    return array_map('kund_guest_out', $q->fetchAll());
}

/** One guest (with the given year's check-in and results), or null. */
function kund_guest_one(int $id, int $year): ?array
{
    $q = kund_db()->prepare(KUND_GUEST_SELECT . ' WHERE g.id = ?');
    $q->execute([$year, $id]);
    $row = $q->fetch();
    return $row ? kund_guest_out($row) : null;
}

/**
 * What is recorded for a guest (each item blocks deleting them). Empty = may be deleted.
 * The database refuses the delete as well (foreign keys), so nothing is lost if one is missed.
 */
function kund_guest_links(int $id): array
{
    $checks = [
        // A check-in for the active year is made by registering itself, so it doesn't block deleting
        'Check-ins in earlier years or game results' => 'SELECT 1 FROM participation WHERE guest_id = ? AND (games_played > 0 OR (checked_in_at IS NOT NULL AND event_year <> (SELECT year FROM event_years WHERE is_active = 1 LIMIT 1))) LIMIT 1',
        'Attendance years'          => 'SELECT 1 FROM guest_attendance WHERE guest_id = ? LIMIT 1',
        'Collected awards'          => 'SELECT 1 FROM participation WHERE guest_id = ? AND award_collected_at IS NOT NULL LIMIT 1',
        'Announced prizes'          => 'SELECT 1 FROM winners WHERE guest_id = ? LIMIT 1',
        'Grand prize draws'         => 'SELECT 1 FROM draws WHERE guest_id = ? LIMIT 1',
        'Shared photos'             => 'SELECT 1 FROM guest_photos WHERE guest_id = ? LIMIT 1',
        'Photo consents'            => 'SELECT 1 FROM photo_consents WHERE guest_id = ? LIMIT 1',
        'Family members'            => 'SELECT 1 FROM guests WHERE parent_id = ? LIMIT 1',
        'Congratulations messages'  => 'SELECT 1 FROM notifications WHERE guest_id = ? LIMIT 1',
    ];
    $out = [];
    foreach ($checks as $label => $sql) {
        $args = substr_count($sql, '?') === 2 ? [$id, $id] : [$id];
        if (kund_row($sql, $args)) {
            $out[] = $label;
        }
    }
    return $out;
}

/** Create a guest; returns the new number. $password = null for family members. */
function kund_guest_insert(array $g, ?string $passwordHash, bool $mustChange): int
{
    kund_exec(
        'INSERT INTO guests (name, category, phone, email, notes, parent_id, source, is_active, password_hash, must_change_password)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
        [
            $g['name'], $g['category'], ($g['phone'] ?? '') ?: null, ($g['email'] ?? '') ?: null, ($g['notes'] ?? '') ?: null,
            $g['parent'] ?? null, $g['source'], $passwordHash, $mustChange ? 1 : 0,
        ]
    );
    return (int) kund_db()->lastInsertId();
}

/** Rank thresholds (Ranks & attendance settings; defaults 1, 2, 3, 5). */
function kund_rank_thresholds(): array
{
    $defaults = ['silver' => 1, 'gold' => 2, 'platinum' => 3, 'crystal' => 5];
    $row = kund_row("SELECT value FROM settings WHERE setting_key = 'ranks'");
    $value = $row ? json_decode($row['value'], true) : null;
    $out = $defaults;
    foreach ($defaults as $k => $v) {
        if (is_array($value) && is_int($value[$k] ?? null)) {
            $out[$k] = $value[$k];
        }
    }
    return $out;
}

/* ---------------------------------------------------------------- registrations */

/** An application row (with its family) → the shape the staff pages use. */
function kund_reg_out(array $r, array $family): array
{
    return [
        'id' => 'R-' . $r['id'],
        'year' => (int) $r['event_year'],
        'type' => $r['type'],
        'name' => $r['name'],
        'email' => $r['email'] ?? '',
        'phone' => $r['phone'] ?? '',
        'signIn' => $r['sign_in'],
        'note' => $r['note'] ?? '',
        'status' => $r['status'],
        'submitted' => kund_iso($r['submitted_at']),
        'reviewedBy' => $r['reviewer'] ?? '',
        'reviewedAt' => kund_iso($r['reviewed_at']),
        'reason' => $r['reason'] ?? '',
        'guestId' => $r['guest_id'] === null ? null : 'G-' . $r['guest_id'],
        'children' => array_map(fn ($f) => $f['name'], $family),
        'childIds' => array_map(fn ($f) => $f['guest_id'] === null ? null : 'G-' . $f['guest_id'], $family),
    ];
}

const KUND_REG_SELECT = 'SELECT r.*, s.name AS reviewer FROM registrations r LEFT JOIN staff s ON s.id = r.reviewed_by';

/** Family names of many applications at once: [registration id => rows]. */
function kund_reg_family(array $ids): array
{
    if (!$ids) {
        return [];
    }
    $q = kund_db()->prepare('SELECT registration_id, name, guest_id FROM registration_family WHERE registration_id IN (' .
        implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY registration_id, position');
    $q->execute(array_values($ids));
    $out = [];
    foreach ($q->fetchAll() as $f) {
        $out[(int) $f['registration_id']][] = $f;
    }
    return $out;
}

/** Number of applications waiting for review in the active year. */
function kund_pending_registrations(): int
{
    return (int) (kund_row("SELECT COUNT(*) AS n FROM registrations r JOIN event_years y ON y.year = r.event_year AND y.is_active = 1 WHERE r.status = 'pending'")['n'] ?? 0);
}
