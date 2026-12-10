<?php
/**
 * GET /api/registrations/get?id=R-12 — one application with its family, and (while it is
 * waiting) the account holders with the same email or mobile number: probably a returning
 * guest, who must keep their permanent Guest ID. People section (administrators and IT Desk).
 *
 * readOnly is true for an application of a past event year (it can't be approved or rejected).
 * emailTaken: a different guest already uses the applicant's email, so "a different person"
 * can't be chosen (one guest per email address).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('registrations');
    $id = kund_reg_num($_GET['id'] ?? null);
    $row = $id ? kund_row(KUND_REG_SELECT . ' WHERE r.id = ?', [$id]) : null;
    if (!$row) {
        kund_fail(404, 'not_found', 'Application not found.');
    }
    $reg = kund_reg_out($row, kund_reg_family([$id])[$id] ?? []);
    $pending = $row['status'] === 'pending';
    $email = (string) ($row['email'] ?? '');
    return [
        'registration' => $reg,
        'readOnly' => (int) $row['event_year'] !== kund_active_year(),
        'matches' => $pending ? kund_same_contact((string) ($row['phone'] ?? ''), $email) : [],
        'emailTaken' => $pending && kund_email_owner($email) !== null,
    ];
});
