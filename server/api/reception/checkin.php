<?php
/**
 * POST /api/reception/checkin {id} — check a guest in for the active event year (Event desks;
 * administrators and IT Desk). Only active guests; family members follow their own status.
 * Checked in already (for example at another desk) → 409 "already" with the guest as recorded,
 * nothing changes. The check-in counts as a National Day attended and, for an account holder,
 * enters them in the grand prize draw.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('reception');
    $in = kund_input();
    $id = kund_guest_num($in['id'] ?? null);
    $year = kund_require_active_year();
    kund_tx(function () use ($me, $id, $year): void {
        $g = $id ? kund_row('SELECT is_active FROM guests WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$g) {
            kund_fail(404, 'not_found', 'Guest not found.');
        }
        if (!(int) $g['is_active']) {
            kund_fail(409, 'inactive', "This guest is inactive and can't be checked in. An administrator can reactivate them.");
        }
        if (!kund_check_in($id, $year, (int) $me['id'])) {
            kund_fail(409, 'already', 'This guest is already checked in.', ['guest' => kund_desk_guests('g.id = ?', [$id])[0] ?? null]);
        }
        kund_audit('guest.checked_in', 'G-' . $id, ['year' => $year]);
    });
    return ['guest' => kund_desk_guests('g.id = ?', [$id])[0] ?? null];
});
