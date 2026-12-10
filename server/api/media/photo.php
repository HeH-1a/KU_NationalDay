<?php
/**
 * GET /api/media/photo?id=P-12[&size=t] — an official gallery photo's image (size=t: the 480 px
 * thumbnail). Photos in an album are public; unassigned photos only for staff who can open the
 * Gallery library. Answers with the image itself (not JSON), or 404.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_security_headers(true);
try {
kund_session_start();
$id = kund_photo_num($_GET['id'] ?? null, 'P');
$p = $id ? kund_row('SELECT file_name, album_id FROM photos WHERE id = ?', [$id]) : null;
if (!$p) {
    kund_media_missing();
}
$public = $p['album_id'] !== null;
if (!$public) {
    $staff = kund_staff();
    if (!$staff || !kund_can($staff['role'], 'photos')) {
        kund_media_missing();
    }
}
kund_send_image('photos', $p['file_name'], ($_GET['size'] ?? '') === 't', $public);
} catch (Throwable $e) {                          // database unavailable or any other problem: no image
    error_log('[KU National Day media] ' . $e->getMessage());
    kund_media_missing();
}
