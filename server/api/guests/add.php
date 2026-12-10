<?php
/**
 * POST /api/guests/add {name, category, phone, email, notes, checkIn, confirmSame} — add a guest
 * (Guests page → Add guest). People section (administrators and IT Desk).
 *
 * The new guest gets the next permanent Guest ID and a temporary password, returned once and
 * saved only as a hash; they must choose their own password after signing in. checkIn: also
 * check them in for the active event year.
 * A guest with the same mobile number is probably the same person, who must keep their Guest ID:
 * the first request is refused with the matching guests ("same_contact"); sending it again with
 * confirmSame: true creates a new Guest ID. An email already used by a guest is always refused
 * (one guest per email address).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('guests');
    $in = kund_input();
    $year = kund_require_active_year();
    $name = kund_text($in, 'name', 150);
    $category = $in['category'] ?? '';
    $phone = kund_phone($in, 'phone');
    $email = kund_email($in, 'email');
    $notes = kund_text($in, 'notes', 300);
    $checkIn = ($in['checkIn'] ?? false) === true;
    $confirmSame = ($in['confirmSame'] ?? false) === true;
    if ($name === '') {
        kund_fail(422, 'name', 'Enter the full name.');
    }
    if (!is_string($category) || !in_array($category, KUND_CATEGORIES, true)) {
        kund_fail(422, 'category', 'Choose a category.');
    }

    $password = kund_temp_password();
    $id = kund_tx(function () use ($me, $year, $name, $category, $phone, $email, $notes, $checkIn, $confirmSame, $password): int {
        $owner = kund_email_owner($email);
        if ($owner) {
            kund_fail(409, 'email_taken', 'This email already belongs to another guest:', ['detail' => 'G-' . $owner['id']]);
        }
        $same = kund_same_contact($phone, $email);
        if ($same && !$confirmSame) {
            kund_fail(409, 'same_contact', 'This person may already have a Guest ID.', ['matches' => $same]);
        }
        $id = kund_guest_insert(
            ['name' => $name, 'category' => $category, 'phone' => $phone, 'email' => $email, 'notes' => $notes, 'source' => 'admin'],
            password_hash($password, PASSWORD_ARGON2ID), true
        );
        if ($checkIn) {
            kund_exec('INSERT INTO participation (guest_id, event_year, checked_in_at, checked_in_by) VALUES (?, ?, NOW(), ?)', [$id, $year, $me['id']]);
        }
        kund_audit('guest.created', 'G-' . $id, array_filter(['category' => $category, 'checked in' => $checkIn ? $year : null]));
        return $id;
    });
    return ['id' => 'G-' . $id, 'name' => $name, 'password' => $password];
});
