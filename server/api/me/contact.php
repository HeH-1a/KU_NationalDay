<?php
/**
 * POST /api/me/contact {phone, email} — the signed-in guest updates their own mobile number and
 * email (Profile). At least one is needed; an email already used by another guest is refused
 * (one guest per email). Their name can only be changed by staff.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_guest();
    $in = kund_input();
    $phone = kund_phone($in, 'phone');
    $email = kund_email($in, 'email');
    if ($phone === '' && $email === '') {
        kund_fail(422, 'contact', 'Enter a mobile number or an email.');
    }
    kund_tx(function () use ($me, $phone, $email): void {
        if (kund_email_owner($email, (int) $me['id'])) {
            kund_fail(409, 'email_taken', 'This email is already used by another guest.');
        }
        kund_exec('UPDATE guests SET phone = ?, email = ? WHERE id = ?', [$phone ?: null, $email ?: null, $me['id']]);
        kund_audit('guest.contact_updated', 'G-' . $me['id'], ['by' => 'guest']);
    });
    return ['phone' => $phone, 'email' => $email];
});
