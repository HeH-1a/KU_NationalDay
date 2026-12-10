<?php
/**
 * POST /api/registrations/reject {id: "R-12", reason} — reject a waiting application of the
 * active event year, with an optional reason (up to 300 characters). No Guest ID is created.
 * People section (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('registrations');
    $in = kund_input();
    $id = kund_reg_num($in['id'] ?? null);
    $reason = kund_text($in, 'reason', 300);
    if (!$id) {
        kund_fail(404, 'not_found', 'Application not found.');
    }
    kund_tx(function () use ($me, $id, $reason): void {
        $r = kund_row('SELECT event_year, status FROM registrations WHERE id = ? FOR UPDATE', [$id]);
        if (!$r) {
            kund_fail(404, 'not_found', 'Application not found.');
        }
        if ((int) $r['event_year'] !== kund_active_year()) {
            kund_fail(409, 'past_year', "You're viewing a past event. Its records can't be changed.");
        }
        if ($r['status'] !== 'pending') {
            kund_fail(409, 'decided', 'This application has already been decided.');
        }
        kund_exec("UPDATE registrations SET status = 'rejected', reviewed_by = ?, reviewed_at = NOW(), reason = ? WHERE id = ?",
            [$me['id'], $reason ?: null, $id]);
        kund_audit('registration.rejected', 'R-' . $id, $reason !== '' ? ['reason' => $reason] : null);
    });
    $row = kund_row(KUND_REG_SELECT . ' WHERE r.id = ?', [$id]);
    return ['registration' => kund_reg_out($row, kund_reg_family([$id])[$id] ?? [])];
});
