<?php
/**
 * POST /api/reception/walkin {name, category, phone, email, notes, family: [names], confirmSame} — register a walk-in at the Reception desk (Event desks; administrators and
 * IT Desk). Everything is saved together or not at all:
 *  - the guest gets the next permanent Guest ID and a temporary password (returned once, saved
 *    only as a hash; they choose their own after signing in);
 *  - each family member (up to 12) gets their own Guest ID linked to them (no password);
 *  - all of them are checked in for the active year straight away (registering = attending).
 * Same mobile number as a guest → refused once with the matches ("same_contact"); sending it
 * again with confirmSame: true registers a new Guest ID. An email already used is refused.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('reception');
    $in = kund_input();
    $year = kund_require_active_year();
    $name = kund_text($in, 'name', 150);
    $category = $in['category'] ?? '';
    $phone = kund_phone($in, 'phone');
    $email = kund_email($in, 'email');
    $notes = kund_text($in, 'notes', 300);
    $checkIn = true;                                // registering = attending the active year
    $confirmSame = ($in['confirmSame'] ?? false) === true;
    if ($name === '') {
        kund_fail(422, 'name', 'Enter the full name.');
    }
    if (!is_string($category) || !in_array($category, KUND_CATEGORIES, true)) {
        kund_fail(422, 'category', 'Choose a category.');
    }
    $family = [];
    $raw = $in['family'] ?? [];
    if (!is_array($raw) || !array_is_list($raw) || count($raw) > KUND_MAX_FAMILY) {
        kund_fail(422, 'family', 'You can add up to 12 family members.');
    }
    foreach ($raw as $value) {
        $child = kund_text(['v' => $value], 'v', 150);
        if ($child !== '') {
            $family[] = $child;
        }
    }

    $password = kund_temp_password();
    $result = kund_tx(function () use ($me, $year, $name, $category, $phone, $email, $notes, $checkIn, $confirmSame, $family, $password): array {
        $owner = kund_email_owner($email);
        if ($owner) {
            kund_fail(409, 'email_taken', 'This email already belongs to another guest:', ['detail' => 'G-' . $owner['id']]);
        }
        $same = kund_same_contact($phone, $email);
        if ($same && !$confirmSame) {
            kund_fail(409, 'same_contact', 'This person may already have a Guest ID.', ['matches' => $same]);
        }
        $id = kund_guest_insert(
            ['name' => $name, 'category' => $category, 'phone' => $phone, 'email' => $email, 'notes' => $notes, 'source' => 'reception'],
            password_hash($password, PASSWORD_ARGON2ID), true
        );
        $members = [];
        foreach ($family as $child) {
            $cid = kund_guest_insert(['name' => $child, 'category' => $category, 'parent' => $id, 'source' => 'reception'], null, false);
            $members[] = ['id' => 'G-' . $cid, 'name' => $child];
        }
        if ($checkIn) {
            foreach (array_merge([$id], array_map(fn ($m) => kund_guest_num($m['id']), $members)) as $gid) {
                kund_check_in($gid, $year, (int) $me['id']);
            }
        }
        kund_audit('guest.created', 'G-' . $id, array_filter([
            'walk-in' => true, 'checked in' => $checkIn ? $year : null,
            'family' => $members ? implode(', ', array_map(fn ($m) => $m['id'], $members)) : null,
        ]));
        foreach ($members as $m) {
            kund_audit('guest.created', $m['id'], ['walk-in family member of' => 'G-' . $id]);
        }
        return ['id' => 'G-' . $id, 'family' => $members];
    });
    return $result + ['name' => $name, 'password' => $password, 'checkedIn' => $checkIn];
});
