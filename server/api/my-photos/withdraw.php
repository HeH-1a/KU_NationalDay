<?php
/**
 * POST /api/my-photos/withdraw {id: "S-12"} — the signed-in guest withdraws one of their own
 * photos while it is still waiting for approval (the image files are deleted). Approved or
 * rejected photos can't be withdrawn here.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $guest = kund_require_guest();
    $in = kund_input();
    $id = kund_photo_num($in['id'] ?? null, 'S');
    $file = kund_tx(function () use ($guest, $id): string {
        $p = $id ? kund_row('SELECT guest_id, status, file_name FROM guest_photos WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$p || (int) $p['guest_id'] !== (int) $guest['id']) {
            kund_fail(404, 'not_found', 'That photo no longer exists.');
        }
        if ($p['status'] !== 'pending') {
            kund_fail(409, 'decided', 'Only photos waiting for approval can be withdrawn.');
        }
        kund_exec('DELETE FROM guest_photos WHERE id = ?', [$id]);
        kund_audit('photo.withdrawn', 'G-' . $guest['id'], ['photo' => 'S-' . $id]);
        return $p['file_name'];
    });
    kund_delete_image('guest', $file);
    return ['ok' => true];
});
