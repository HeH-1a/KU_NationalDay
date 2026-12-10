<?php
/**
 * POST /api/guests/active {id, active} — deactivate or reactivate a guest (their Guest ID and
 * records stay). A deactivated account holder is signed out at once and can't sign in; their
 * family members keep their own status (Phase 2 decision). People section.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('guests');
    $in = kund_input();
    $id = kund_guest_num($in['id'] ?? null);
    $active = ($in['active'] ?? null) === true;
    kund_tx(function () use ($id, $active): void {
        $g = $id ? kund_row('SELECT is_active FROM guests WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$g) {
            kund_fail(404, 'not_found', 'Guest not found.');
        }
        if ((bool) (int) $g['is_active'] === $active) {
            return;                                    // already so (e.g. a second click): nothing to log
        }
        kund_exec('UPDATE guests SET is_active = ? WHERE id = ?', [$active ? 1 : 0, $id]);
        kund_audit($active ? 'guest.reactivated' : 'guest.deactivated', 'G-' . $id);
    });
    return ['guest' => kund_guest_one($id, (int) kund_active_year())];
});
