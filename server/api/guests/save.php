<?php
/**
 * POST /api/guests/save {id, name, phone, email, category, notes} — change a guest's details
 * (guest record page). The Guest ID never changes. An email already used by another guest is
 * refused (one guest per email address). People section (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('guests');
    $in = kund_input();
    $id = kund_guest_num($in['id'] ?? null);
    $name = kund_text($in, 'name', 150);
    $category = $in['category'] ?? '';
    $phone = kund_phone($in, 'phone');
    $email = kund_email($in, 'email');
    $notes = kund_text($in, 'notes', 300);
    if ($name === '') {
        kund_fail(422, 'name', 'Enter the full name.');
    }
    if (!is_string($category) || !in_array($category, KUND_CATEGORIES, true)) {
        kund_fail(422, 'category', 'Choose a category.');
    }
    kund_tx(function () use ($id, $name, $category, $phone, $email, $notes): void {
        $g = $id ? kund_row('SELECT name, category, phone, email, notes FROM guests WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$g) {
            kund_fail(404, 'not_found', 'Guest not found.');
        }
        $owner = kund_email_owner($email, $id);
        if ($owner) {
            kund_fail(409, 'email_taken', 'This email already belongs to another guest:', ['detail' => 'G-' . $owner['id']]);
        }
        $new = ['name' => $name, 'category' => $category, 'phone' => $phone ?: null, 'email' => $email ?: null, 'notes' => $notes ?: null];
        $changed = array_keys(array_filter($new, fn ($v, $k) => $g[$k] !== $v, ARRAY_FILTER_USE_BOTH));
        kund_exec('UPDATE guests SET name = ?, category = ?, phone = ?, email = ?, notes = ? WHERE id = ?',
            [$name, $category, $new['phone'], $new['email'], $new['notes'], $id]);
        kund_audit('guest.updated', 'G-' . $id, $changed ? ['changed' => implode(', ', $changed)] : ['no changes' => true]);
    });
    return ['guest' => kund_guest_one($id, (int) kund_active_year())];
});
