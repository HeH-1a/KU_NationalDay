<?php
/**
 * POST /api/my-photos/upload (multipart form) — the signed-in guest shares photos for approval.
 *   consent   must be "agreed" (the guest ticked the photo consent in the dialog), with
 *   version   the consent text version the page showed (must be the current one)
 *   files[]   1–10 images: JPG, PNG or WebP, up to 4 MB each (checked and re-saved, removing
 *             hidden location and camera data — see gallery.php)
 *   titles[], captions[]  optional, one per file (up to 100 / 300 characters)
 * In one transaction: a consent record (Guest ID, consent version, active event year, time) and
 * every photo, each pointing to that consent. Without consent nothing is saved. Photos wait for
 * staff approval; the event year is kept as the photo's label.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $guest = kund_require_guest();
    $year = kund_require_active_year();
    $files = kund_require_files('files', KUND_GUEST_MAX_FILES, 'Send at most 10 photos at a time.');
    if (($_POST['consent'] ?? '') !== 'agreed') {
        kund_fail(422, 'consent', 'Please agree to the photo consent before sending.');
    }
    if (($_POST['version'] ?? '') !== KUND_CONSENT_VERSION) {
        kund_fail(409, 'consent_version', 'The photo consent has changed. Reload the page and read it again.');
    }
    $titles = is_array($_POST['titles'] ?? null) ? array_values($_POST['titles']) : [];
    $captions = is_array($_POST['captions'] ?? null) ? array_values($_POST['captions']) : [];
    $meta = [];
    foreach ($files as $i => $f) {
        $meta[] = [kund_text(['v' => $titles[$i] ?? ''], 'v', 100), kund_text(['v' => $captions[$i] ?? ''], 'v', 300)];
    }

    $stored = [];
    try {
        foreach ($files as $f) {
            $stored[] = kund_store_image($f, 'guest');
        }
        $ids = kund_tx(function () use ($guest, $year, $stored, $meta): array {
            kund_exec('INSERT INTO photo_consents (guest_id, event_year, version) VALUES (?, ?, ?)', [$guest['id'], $year, KUND_CONSENT_VERSION]);
            $consent = (int) kund_db()->lastInsertId();
            $ids = [];
            foreach ($stored as $i => [$file, $w, $h]) {
                kund_exec('INSERT INTO guest_photos (guest_id, consent_id, year_label, title, caption, file_name, width, height) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [$guest['id'], $consent, $year, $meta[$i][0] ?: null, $meta[$i][1] ?: null, $file, $w, $h]);
                $ids[] = 'S-' . kund_db()->lastInsertId();
            }
            kund_audit('photos.submitted', 'G-' . $guest['id'], ['photos' => count($ids), 'consent' => 'C-' . $consent, 'version' => KUND_CONSENT_VERSION]);
            return $ids;
        });
    } catch (Throwable $e) {
        foreach ($stored as $s) {
            kund_delete_image('guest', $s[0]);
        }
        throw $e;
    }
    return ['ids' => $ids];
});
