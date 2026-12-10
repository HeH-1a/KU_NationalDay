<?php
/**
 * POST /api/registrations/submit — the public registration form (no sign-in needed).
 *   {type, name, email, country, phone, studentId, jobTitle, family: [names], password, website}
 *
 * Saves one application as "pending" in the active event year, with its family members
 * (up to 12). Staff approve it on the Registrations page, which creates the Guest IDs.
 * The server repeats every check of the form:
 *  - student, staff: a university email (Event settings domains) — they sign in with it;
 *  - visitor, graduate: a mobile number — they sign in with it; graduate: previous student ID;
 *    staff: job title; visitor: optional email;
 *  - password: 8+ characters with a letter and a digit (only its Argon2id hash is saved);
 *  - one waiting application per email / mobile number;
 *  - at most 20 applications per 10 minutes from one address (a shared campus network fits).
 * The hidden "website" field is a trap for bots: when it is filled, nothing is saved but the
 * reply looks the same.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $in = kund_input();
    $year = kund_require_active_year();

    $type = $in['type'] ?? '';
    if (!is_string($type) || !in_array($type, KUND_CATEGORIES, true)) {
        kund_fail(422, 'type', 'Choose a registration type.');
    }
    $signIn = ($type === 'student' || $type === 'staff') ? 'email' : 'mobile';
    $name = kund_text($in, 'name', 150);
    if ($name === '') {
        kund_fail(422, 'name', 'Enter your full name.');
    }

    // Email: required (university) for students and staff, optional for visitors, none for graduates
    $email = $type === 'graduate' ? '' : kund_email($in, 'email');
    if ($signIn === 'email') {
        if ($email === '') {
            kund_fail(422, 'email', 'Enter your university email address.');
        }
        if (!kund_university_email($email, kund_university_domains())) {
            kund_fail(422, 'email', 'Use your university email address.');
        }
    }

    // Mobile: country code + local number; required for visitors and graduates
    $local = preg_replace('/[\s\-()]/', '', kund_text($in, 'phone', 30)) ?? '';
    $phone = '';
    if ($local !== '') {
        $country = $in['country'] ?? 'BH';
        if (!is_string($country) || !isset(KUND_DIAL[$country]) || !preg_match('/^\d{6,12}$/', $local)) {
            kund_fail(422, 'phone', 'Enter a valid mobile number.');
        }
        $phone = KUND_DIAL[$country] . ' ' . $local;
    }
    if ($signIn === 'mobile' && $phone === '') {
        kund_fail(422, 'phone', 'Enter your mobile number.');
    }

    // Type details, kept in the application's note (the staff page labels it by type)
    $note = '';
    if ($type === 'graduate') {
        $note = kund_text($in, 'studentId', 20);
        if (!preg_match('/^[A-Za-z0-9\-]{4,20}$/', $note)) {
            kund_fail(422, 'studentId', 'Enter your previous student ID (4–20 letters, digits or dashes).');
        }
    } elseif ($type === 'staff') {
        $note = kund_text($in, 'jobTitle', 80);
        if ($note === '') {
            kund_fail(422, 'jobTitle', 'Enter your job title.');
        }
    }

    // Family members: names only, up to 12
    $family = [];
    $raw = $in['family'] ?? [];
    if (!is_array($raw) || !array_is_list($raw) || count($raw) > KUND_MAX_FAMILY) {
        kund_fail(422, 'family', 'You can add up to 12 family members.');
    }
    foreach ($raw as $i => $value) {
        $child = kund_text(['v' => $value], 'v', 150);
        if ($child !== '') {
            $family[] = $child;
        }
    }

    $password = is_string($in['password'] ?? null) ? $in['password'] : '';
    if (!kund_strong_password($password)) {
        kund_fail(422, 'weak', 'The password needs at least 8 characters, with a letter and a digit.');
    }

    $trap = is_string($in['website'] ?? null) && trim($in['website']) !== '';
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');

    $saved = kund_tx(function () use ($trap, $ip, $year, $type, $name, $email, $phone, $signIn, $note, $family, $password): ?int {
        if (!kund_rate_ok('register|' . $ip, 20, 600)) {
            kund_fail(429, 'too_many', 'Too many applications from this connection. Please try again in a few minutes.');
        }
        if ($trap) {
            return null;
        }
        // One waiting application per sign-in email / mobile number
        $waiting = $signIn === 'email'
            ? kund_row("SELECT id FROM registrations WHERE status = 'pending' AND event_year = ? AND email = ? LIMIT 1 FOR UPDATE", [$year, $email])
            : kund_row("SELECT id FROM registrations WHERE status = 'pending' AND event_year = ? AND sign_in = 'mobile' AND RIGHT(REGEXP_REPLACE(phone, '[^0-9]', ''), 8) = ? LIMIT 1 FOR UPDATE", [$year, kund_phone_key($phone)]);
        if ($waiting) {
            kund_fail(409, 'waiting', $signIn === 'email'
                ? 'An application with this email is already waiting for review.'
                : 'An application with this mobile number is already waiting for review.');
        }
        kund_exec(
            'INSERT INTO registrations (event_year, type, name, email, phone, sign_in, note, password_hash) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
            [$year, $type, $name, $email ?: null, $phone ?: null, $signIn, $note ?: null, password_hash($password, PASSWORD_ARGON2ID)]
        );
        $id = (int) kund_db()->lastInsertId();
        foreach ($family as $i => $child) {
            kund_exec('INSERT INTO registration_family (registration_id, position, name) VALUES (?, ?, ?)', [$id, $i + 1, $child]);
        }
        kund_audit('registration.submitted', 'R-' . $id, ['type' => $type, 'family' => count($family)],
            ['type' => 'guest', 'id' => null, 'name' => $name]);
        return $id;
    });

    // The same reply whether or not it was saved (bots learn nothing)
    return ['ok' => true, 'signIn' => $signIn, 'people' => 1 + count($family)];
});
