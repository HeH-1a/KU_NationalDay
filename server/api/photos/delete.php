<?php
/**
 * POST /api/photos/delete {id: "P-12"} — delete an official photo and its image files.
 * Gallery library (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('photos');
    $in = kund_input();
    $id = kund_photo_num($in['id'] ?? null, 'P');
    $file = kund_tx(function () use ($id): string {
        $p = $id ? kund_row('SELECT title, file_name FROM photos WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$p) {
            kund_fail(404, 'not_found', 'That photo no longer exists.');
        }
        kund_exec('DELETE FROM photos WHERE id = ?', [$id]);
        kund_audit('photo.deleted', 'P-' . $id, ['title' => $p['title']]);
        return $p['file_name'];
    });
    kund_delete_image('photos', $file);                  // after the database change is saved
    return ['ok' => true];
});
