<?php
/**
 * GET /api/media/guest?id=S-12[&size=t] — a guest photo's image (size=t: the thumbnail).
 * Who may see it:
 *  - everyone: approved photos of a year other than the active one (the public Guest photos album);
 *  - the guest who shared it (any status);
 *  - staff who can open Guest photo approval.
 * Answers with the image itself (not JSON), or 404 — the same for "missing" and "not allowed".
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_security_headers(true);
try {
kund_session_start();
$id = kund_photo_num($_GET['id'] ?? null, 'S');
$p = $id ? kund_row('SELECT guest_id, file_name, status, year_label FROM guest_photos WHERE id = ?', [$id]) : null;
if (!$p) {
    kund_media_missing();
}
$public = $p['status'] === 'approved' && (int) $p['year_label'] !== kund_active_year();
if (!$public) {
    $staff = kund_staff();
    $guest = $staff ? null : kund_guest();
    $allowed = ($staff && kund_can($staff['role'], 'guest_photos')) || ($guest && (int) $guest['id'] === (int) $p['guest_id']);
    if (!$allowed) {
        kund_media_missing();
    }
}
kund_send_image('guest', $p['file_name'], ($_GET['size'] ?? '') === 't', $public);
} catch (Throwable $e) {                          // database unavailable or any other problem: no image
    error_log('[KU National Day media] ' . $e->getMessage());
    kund_media_missing();
}
