<?php
/**
 * GET /api/guest-photos/list — every guest photo (all years) with the sharer's Guest ID and name,
 * for Guest photo approval (pending / approved / rejected tabs). Staff only — the public never
 * sees who shared a photo. Gallery library (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('guest_photos');
    $rows = kund_db()->query('SELECT p.*, g.name AS guest_name FROM guest_photos p JOIN guests g ON g.id = p.guest_id ORDER BY p.uploaded_at DESC, p.id DESC')->fetchAll();
    return ['photos' => array_map(fn ($p) => kund_guest_photo_out($p, true), $rows)];
});
