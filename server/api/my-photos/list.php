<?php
/**
 * GET /api/my-photos/list — the signed-in guest's own shared photos, every year, newest first,
 * with each one's status (pending, approved, rejected and the reason).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $guest = kund_require_guest();
    $q = kund_db()->prepare('SELECT * FROM guest_photos WHERE guest_id = ? ORDER BY uploaded_at DESC, id DESC');
    $q->execute([$guest['id']]);
    return ['photos' => array_map(fn ($p) => kund_guest_photo_out($p, false), $q->fetchAll()), 'consentVersion' => KUND_CONSENT_VERSION];
});
