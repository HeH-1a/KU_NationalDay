<?php
/**
 * auth.php — who is signed in, and staff / guest sign-in.
 *
 * Staff sign-in: username + password (password_hash, Argon2id). After 5 wrong passwords in a
 * row the account is locked for 1 minute (staff.failed_attempts / staff.locked_until). Unknown
 * usernames are locked the same way (login_throttle), so the replies never reveal whether a
 * username exists. Inactive accounts are refused.
 *
 * Guest sign-in: Guest ID (G-1001, g1001 or 1001), email or mobile number + password (plain
 * digits: up to 7 are a Guest ID, 8 or more a mobile number). Every
 * password is checked. 5 wrong passwords lock that account (or identifier) for 30 seconds.
 * Family members sign in through the account holder; inactive accounts are refused.
 *
 * The signed-in staff member or guest is read again from the database on every request, so
 * a role change or deactivation counts at once. A new staff password (Team page) signs that
 * person out everywhere: sessions started before staff.password_changed_at end.
 */

declare(strict_types=1);

const KUND_MAX_FAILURES = 5;
const KUND_LOCK_SECONDS = 60;                      // staff sign-in
const KUND_GUEST_LOCK_SECONDS = 30;                // guest sign-in (user decision 2026-12-11)
// A real Argon2id hash of a random value, checked when the account doesn't exist, so a wrong
// username takes as long as a wrong password.
const KUND_DUMMY_HASH = '$argon2id$v=19$m=65536,t=4,p=1$akJ2ZjloRC5mSzgzTXhNWA$jt9t+cwtstw/4Tm8fblHlyVgxlNe0xJP3CPUAJDCK5o';

const KUND_WRONG_STAFF = 'The username or password is not correct.';
const KUND_WRONG_GUEST = 'The Guest ID or password is not correct.';
const KUND_LOCKED      = 'Too many failed attempts. Sign-in is locked for 1 minute.';
const KUND_GUEST_LOCKED = 'Too many failed attempts. Sign-in is locked for 30 seconds.';

function kund_strong_password(string $p): bool
{
    return strlen($p) >= 8 && strlen($p) <= 200 && preg_match('/[A-Za-z]/', $p) === 1 && preg_match('/\d/', $p) === 1;
}

/* ---------------------------------------------------------------- who is signed in */

function kund_staff_public(array $s): array
{
    return ['id' => 'S-' . $s['id'], 'name' => $s['name'], 'username' => $s['username'], 'role' => $s['role']];
}

function kund_guest_public(array $g): array
{
    return ['id' => 'G-' . $g['id'], 'name' => $g['name'], 'mustChangePassword' => (bool) $g['must_change_password']];
}

/** The signed-in staff member (active, read now from the database), or null. */
function kund_staff(): ?array
{
    if (array_key_exists('kund_current_staff', $GLOBALS)) {
        return $GLOBALS['kund_current_staff'];
    }
    $GLOBALS['kund_current_staff'] = null;
    $id = $_SESSION['staff_id'] ?? null;
    if (!is_int($id)) {
        return null;
    }
    $now = time();
    $expired = $now - (int) ($_SESSION['staff_seen'] ?? 0) > KUND_STAFF_IDLE || $now - (int) ($_SESSION['staff_since'] ?? 0) > KUND_STAFF_MAX;
    $row = $expired ? null : kund_row('SELECT id, name, username, role, is_active, UNIX_TIMESTAMP(password_changed_at) AS pw_at FROM staff WHERE id = ?', [$id]);
    // Deactivated, or a new password was set after this sign-in ("signed out everywhere")
    if (!$row || !(int) $row['is_active'] || ($row['pw_at'] !== null && (int) $row['pw_at'] > (int) ($_SESSION['staff_since'] ?? 0))) {
        unset($_SESSION['staff_id'], $_SESSION['staff_seen'], $_SESSION['staff_since']);
        return null;
    }
    $_SESSION['staff_seen'] = $now;
    return $GLOBALS['kund_current_staff'] = $row;
}

/** The signed-in staff member, or 401. */
function kund_require_staff(): array
{
    $staff = kund_staff();
    if (!$staff) {
        kund_fail(401, 'signed_out', 'Please sign in again.');
    }
    return $staff;
}

/**
 * A short fingerprint of a guest's stored password hash, kept in their session: when staff reset
 * the password (or the guest changes it on another device) the stored hash changes and every
 * other session of that guest ends ("signed out everywhere").
 */
function kund_guest_pw_mark(?string $hash): string
{
    return substr(hash('sha256', (string) $hash), 0, 16);
}

/** The signed-in guest (active account holder, read now from the database), or null. */
function kund_guest(): ?array
{
    if (array_key_exists('kund_current_guest', $GLOBALS)) {
        return $GLOBALS['kund_current_guest'];
    }
    $GLOBALS['kund_current_guest'] = null;
    $id = $_SESSION['guest_id'] ?? null;
    if (!is_int($id)) {
        return null;
    }
    $now = time();
    $row = $now - (int) ($_SESSION['guest_seen'] ?? 0) > KUND_GUEST_IDLE ? null
        : kund_row('SELECT id, name, is_active, parent_id, must_change_password, password_hash FROM guests WHERE id = ?', [$id]);
    // Deactivated, now a family member, or the password was reset or changed since this sign-in
    if (!$row || !(int) $row['is_active'] || $row['parent_id'] !== null
        || !hash_equals(kund_guest_pw_mark($row['password_hash']), (string) ($_SESSION['guest_pw'] ?? ''))) {
        unset($_SESSION['guest_id'], $_SESSION['guest_seen'], $_SESSION['guest_pw']);
        return null;
    }
    unset($row['password_hash']);
    $_SESSION['guest_seen'] = $now;
    return $GLOBALS['kund_current_guest'] = $row;
}

/** The signed-in guest, or 401. Until a reset password is changed, only that change is allowed. */
function kund_require_guest(bool $allowMustChange = false): array
{
    $guest = kund_guest();
    if (!$guest) {
        kund_fail(401, 'signed_out', 'Please sign in again.');
    }
    if (!$allowMustChange && (int) $guest['must_change_password']) {
        kund_fail(403, 'must_change_password', 'Choose a new password to continue.');
    }
    return $guest;
}

/* ---------------------------------------------------------------- lock after 5 failures */

/** Seconds a login_throttle key is still locked (0 = not locked). Locks the row (FOR UPDATE). */
function kund_throttle_wait(string $key): int
{
    $row = kund_row(
        'SELECT GREATEST(0, TIMESTAMPDIFF(SECOND, NOW(), locked_until)) AS wait FROM login_throttle WHERE throttle_key = ? FOR UPDATE',
        [hash('sha256', $key)]
    );
    return $row ? (int) $row['wait'] : 0;
}

/** One more failure for a key; returns true when it is now locked (for $seconds). */
function kund_throttle_fail(string $key, int $seconds = KUND_LOCK_SECONDS): bool
{
    $hash = hash('sha256', $key);
    $row = kund_row('SELECT failures FROM login_throttle WHERE throttle_key = ? FOR UPDATE', [$hash]);
    $failures = ($row ? (int) $row['failures'] : 0) + 1;
    $locked = $failures >= KUND_MAX_FAILURES;
    kund_exec(
        'INSERT INTO login_throttle (throttle_key, failures, locked_until) VALUES (?, ?, ' . ($locked ? 'NOW() + INTERVAL ' . $seconds . ' SECOND' : 'NULL') . ')
         ON DUPLICATE KEY UPDATE failures = VALUES(failures), locked_until = VALUES(locked_until)',
        [$hash, $locked ? 0 : $failures]
    );
    return $locked;
}

function kund_throttle_clear(string $key): void
{
    kund_exec('DELETE FROM login_throttle WHERE throttle_key = ?', [hash('sha256', $key)]);
}

function kund_locked_error(int $wait, string $message = KUND_LOCKED): never
{
    kund_fail(429, 'locked', $message, ['retryAfter' => max(1, $wait)]);
}

/* ---------------------------------------------------------------- staff sign-in */

function kund_staff_sign_in(string $username, string $password): array
{
    $username = strtolower($username);
    if ($username === '' || $password === '') {
        kund_fail(422, 'missing', 'Enter your username and password.');
    }
    if (strlen($username) > 60 || strlen($password) > 200) {
        kund_fail(401, 'wrong', KUND_WRONG_STAFF);
    }

    // The counters are saved even when the sign-in is refused, so the transaction returns
    // an outcome instead of throwing.
    [$outcome, $staff, $wait] = kund_tx(function () use ($username, $password): array {
        $actor = ['type' => 'staff', 'id' => null, 'name' => $username];
        $s = kund_row(
            'SELECT id, name, username, role, is_active, password_hash, failed_attempts,
                    GREATEST(0, IFNULL(TIMESTAMPDIFF(SECOND, NOW(), locked_until), 0)) AS wait
             FROM staff WHERE username = ? FOR UPDATE',
            [$username]
        );
        if (!$s) {
            $key = 'staff|' . $username;
            $wait = kund_throttle_wait($key);
            if ($wait > 0) {
                return ['locked', null, $wait];
            }
            password_verify($password, KUND_DUMMY_HASH);
            $locked = kund_throttle_fail($key);
            kund_audit($locked ? 'staff.sign_in_locked' : 'staff.sign_in_refused', null, ['reason' => 'unknown username'], $actor);
            return [$locked ? 'locked' : 'wrong', null, KUND_LOCK_SECONDS];
        }
        $actor = ['type' => 'staff', 'id' => (int) $s['id'], 'name' => $s['name']];
        if ((int) $s['wait'] > 0) {
            kund_audit('staff.sign_in_refused', 'S-' . $s['id'], ['reason' => 'locked'], $actor);
            return ['locked', null, (int) $s['wait']];
        }
        if (!password_verify($password, $s['password_hash'])) {
            $failures = (int) $s['failed_attempts'] + 1;
            if ($failures >= KUND_MAX_FAILURES) {
                kund_exec('UPDATE staff SET failed_attempts = 0, locked_until = NOW() + INTERVAL ' . KUND_LOCK_SECONDS . ' SECOND WHERE id = ?', [$s['id']]);
                kund_audit('staff.sign_in_locked', 'S-' . $s['id'], ['failures' => $failures], $actor);
                return ['locked', null, KUND_LOCK_SECONDS];
            }
            kund_exec('UPDATE staff SET failed_attempts = ? WHERE id = ?', [$failures, $s['id']]);
            kund_audit('staff.sign_in_refused', 'S-' . $s['id'], ['reason' => 'wrong password'], $actor);
            return ['wrong', null, 0];
        }
        if (!(int) $s['is_active']) {
            kund_audit('staff.sign_in_refused', 'S-' . $s['id'], ['reason' => 'inactive'], $actor);
            return ['inactive', null, 0];
        }
        $rehash = password_needs_rehash($s['password_hash'], PASSWORD_ARGON2ID) ? password_hash($password, PASSWORD_ARGON2ID) : null;
        kund_exec('UPDATE staff SET failed_attempts = 0, locked_until = NULL' . ($rehash ? ', password_hash = ?' : '') . ' WHERE id = ?',
            $rehash ? [$rehash, $s['id']] : [$s['id']]);
        kund_audit('staff.signed_in', 'S-' . $s['id'], ['role' => $s['role']], $actor);
        return ['ok', $s, 0];
    });

    if ($outcome === 'locked') {
        kund_locked_error($wait);
    }
    if ($outcome === 'inactive') {
        kund_fail(403, 'inactive', 'This staff account is not active. Ask an administrator.');
    }
    if ($outcome !== 'ok') {
        kund_fail(401, 'wrong', KUND_WRONG_STAFF);
    }
    kund_session_renew();
    $_SESSION['staff_id'] = (int) $staff['id'];
    $_SESSION['staff_since'] = $_SESSION['staff_seen'] = time();
    unset($GLOBALS['kund_current_staff']);
    return $staff;
}

/* ---------------------------------------------------------------- guest sign-in */

/**
 * The account holders an identifier can mean (at most 5): a Guest ID, an email address, or
 * the last 8+ digits of a mobile number. Family members are returned too, to say how they sign in.
 */
function kund_guest_candidates(string $identifier): array
{
    $select = 'SELECT id, name, is_active, parent_id, password_hash, must_change_password FROM guests ';
    // "G-1001", "g1001" → Guest ID; plain digits: 4–7 = Guest ID, 8 or more = mobile number
    if (preg_match('/^g-?(\d{4,9})$/i', $identifier, $m) || preg_match('/^(\d{4,7})$/', $identifier, $m)) {
        $q = kund_db()->prepare($select . 'WHERE id = ?');
        $q->execute([(int) $m[1]]);
    } elseif (strpos($identifier, '@') !== false) {
        $q = kund_db()->prepare($select . 'WHERE email = ?');
        $q->execute([strtolower($identifier)]);
    } else {
        $digits = preg_replace('/\D/', '', $identifier) ?? '';
        if (strlen($digits) < 8 || strlen($digits) > 15) {
            return [];
        }
        $q = kund_db()->prepare($select . "WHERE phone IS NOT NULL AND REGEXP_REPLACE(phone, '[^0-9]', '') LIKE ? LIMIT 5");
        $q->execute(['%' . $digits]);
    }
    return $q->fetchAll();
}

function kund_guest_sign_in(string $identifier, string $password): array
{
    if ($identifier === '' || $password === '') {
        kund_fail(422, 'missing', 'Enter your Guest ID and password.');
    }
    if (strlen($identifier) > 190 || strlen($password) > 200) {
        kund_fail(401, 'wrong', KUND_WRONG_GUEST);
    }

    [$outcome, $guest, $wait] = kund_tx(function () use ($identifier, $password): array {
        $all = kund_guest_candidates($identifier);
        $holders = array_values(array_filter($all, fn ($g) => $g['parent_id'] === null));
        // One account found: lock that account (whichever identifier is used); otherwise the identifier
        $key = count($holders) === 1 ? 'guest|id:' . $holders[0]['id'] : 'guest|' . strtolower($identifier);
        $actor = count($holders) === 1
            ? ['type' => 'guest', 'id' => (int) $holders[0]['id'], 'name' => $holders[0]['name']]
            : ['type' => 'guest', 'id' => null, 'name' => preg_replace('/^(.{0,60}).*$/us', '$1', $identifier)];
        $target = count($holders) === 1 ? 'G-' . $holders[0]['id'] : null;

        $wait = kund_throttle_wait($key);
        if ($wait > 0) {
            return ['locked', null, $wait];
        }
        if (!$holders && $all) {
            return ['family', null, 0];                // a family member's own Guest ID: no password to check
        }
        $match = null;
        foreach ($holders as $g) {
            if ($g['password_hash'] !== null && password_verify($password, $g['password_hash'])) {
                $match = $g;
                break;
            }
        }
        if (!$holders) {
            password_verify($password, KUND_DUMMY_HASH);
        }
        if (!$match) {
            $locked = kund_throttle_fail($key, KUND_GUEST_LOCK_SECONDS);
            kund_audit($locked ? 'guest.sign_in_locked' : 'guest.sign_in_refused', $target, ['reason' => $holders ? 'wrong password' : 'unknown identifier'], $actor);
            return [$locked ? 'locked' : 'wrong', null, KUND_GUEST_LOCK_SECONDS];
        }
        $actor = ['type' => 'guest', 'id' => (int) $match['id'], 'name' => $match['name']];
        if (!(int) $match['is_active']) {
            kund_audit('guest.sign_in_refused', 'G-' . $match['id'], ['reason' => 'inactive'], $actor);
            return ['inactive', null, 0];
        }
        kund_throttle_clear($key);
        if (password_needs_rehash($match['password_hash'], PASSWORD_ARGON2ID)) {
            kund_exec('UPDATE guests SET password_hash = ? WHERE id = ?', [password_hash($password, PASSWORD_ARGON2ID), $match['id']]);
        }
        kund_audit('guest.signed_in', 'G-' . $match['id'], null, $actor);
        return ['ok', $match, 0];
    });

    if ($outcome === 'locked') {
        kund_locked_error($wait, KUND_GUEST_LOCKED);
    }
    if ($outcome === 'family') {
        kund_fail(403, 'family', "Family members sign in through the main account. Use the account holder's Guest ID.");
    }
    if ($outcome === 'inactive') {
        kund_fail(403, 'inactive', 'This account is not active. Please ask at the IT Desk.');
    }
    if ($outcome !== 'ok') {
        kund_fail(401, 'wrong', KUND_WRONG_GUEST);
    }
    kund_session_renew();
    $_SESSION['guest_id'] = (int) $guest['id'];
    $_SESSION['guest_seen'] = time();
    $_SESSION['guest_pw'] = kund_guest_pw_mark(kund_row('SELECT password_hash FROM guests WHERE id = ?', [(int) $guest['id']])['password_hash'] ?? null);
    unset($GLOBALS['kund_current_guest']);
    return $guest;
}
