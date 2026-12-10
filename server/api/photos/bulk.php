<?php
/**
 * POST /api/photos/bulk {ids: ["P-1", …], action: "assign" | "unassign" | "category", album?,
 * category?} — organise many official photos at once (one transaction): move them to an album,
 * make them unassigned, or set their category. Gallery library (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('photos');
    $in = kund_input();
    $raw = $in['ids'] ?? null;
    if (!is_array($raw) || !array_is_list($raw) || !$raw || count($raw) > 1000) {
        kund_fail(422, 'invalid', 'Select photos to organise them.');
    }
    $ids = array_values(array_unique(array_filter(array_map(fn ($v) => kund_photo_num($v, 'P'), $raw))));
    if (!$ids) {
        kund_fail(422, 'invalid', 'Select photos to organise them.');
    }
    $action = $in['action'] ?? '';
    $marks = implode(',', array_fill(0, count($ids), '?'));
    $n = kund_tx(function () use ($in, $ids, $action, $marks): int {
        if ($action === 'assign') {
            $album = kund_by_slug('albums', $in['album'] ?? null);
            if (!$album) {
                kund_fail(422, 'album', 'That album no longer exists.');
            }
            $n = kund_exec("UPDATE photos SET album_id = ? WHERE id IN ($marks)", array_merge([$album['id']], $ids));
            kund_audit('photos.assigned', count($ids) . ' photos', ['album' => $album['name_en']]);
        } elseif ($action === 'unassign') {
            $n = kund_exec("UPDATE photos SET album_id = NULL WHERE id IN ($marks)", $ids);
            kund_audit('photos.unassigned', count($ids) . ' photos');
        } elseif ($action === 'category') {
            $cat = kund_by_slug('categories', $in['category'] ?? null);
            if (!$cat) {
                kund_fail(422, 'category', 'Choose a category.');
            }
            $n = kund_exec("UPDATE photos SET category_id = ?, deleted_category_name = NULL, deleted_category_at = NULL WHERE id IN ($marks)", array_merge([$cat['id']], $ids));
            kund_audit('photos.category_set', count($ids) . ' photos', ['category' => $cat['name_en']]);
        } else {
            kund_fail(422, 'invalid', 'This request is not valid.');
        }
        return count($ids);
    });
    return ['changed' => $n, 'photos' => kund_photo_list()];
});
