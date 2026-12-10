<?php
/**
 * POST /api/guest-photos/delete {id: "S-12"} — delete a guest photo and its image files (staff).
 * The guest's consent record stays (it is the record that they agreed). Gallery library
 * (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('guest_photos');
    $in = kund_input();
    $id = kund_photo_num($in['id'] ?? null, 'S');
    $file = kund_tx(function () use ($id): string {
        $p = $id ? kund_row('SELECT guest_id, title, file_name FROM guest_photos WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$p) {
            kund_fail(404, 'not_found', 'That photo no longer exists.');
        }
        kund_exec('DELETE FROM guest_photos WHERE id = ?', [$id]);
        kund_audit('photo.deleted', 'G-' . $p['guest_id'], ['photo' => 'S-' . $id, 'title' => $p['title'] ?? '']);
        return $p['file_name'];
    });
    kund_delete_image('guest', $file);
    return ['ok' => true];
});
