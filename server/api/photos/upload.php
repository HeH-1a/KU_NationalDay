<?php
/**
 * POST /api/photos/upload (multipart form) — add official photos to the gallery. Gallery
 * library (administrators and IT Desk).
 *   files[]   1–20 images: JPG, PNG or WebP, up to 4 MB each (checked and re-saved; see gallery.php)
 *   category  required (a category ID)
 *   album     optional (an album ID; empty = unassigned)
 *   title, caption  optional; for one photo (the photo editor). Several photos take their
 *                   title from the file name.
 * All the photos are saved together or none (a refused file stops the whole upload and says
 * which one); files already written are removed if saving fails.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('photos');
    $files = kund_require_files('files', KUND_STAFF_MAX_FILES, 'Upload at most 20 photos at a time.');
    $category = kund_by_slug('categories', $_POST['category'] ?? null);
    if (!$category) {
        kund_fail(422, 'category', 'Choose a category.');
    }
    $albumId = null;
    if (($_POST['album'] ?? '') !== '') {
        $album = kund_by_slug('albums', $_POST['album']);
        if (!$album) {
            kund_fail(422, 'album', 'That album no longer exists.');
        }
        $albumId = (int) $album['id'];
    }
    $title = kund_text($_POST, 'title', 100);
    $caption = kund_text($_POST, 'caption', 300);

    $stored = [];
    try {
        foreach ($files as $f) {
            $stored[] = kund_store_image($f, 'photos') + ['name' => (string) $f['name']];
        }
        $ids = kund_tx(function () use ($me, $stored, $category, $albumId, $title, $caption): array {
            $ids = [];
            foreach ($stored as [$file, $w, $h, $format]) {
                $t = count($stored) === 1 && $title !== '' ? $title
                    : trim((string) preg_replace('/[_-]+/', ' ', pathinfo($stored[count($ids)]['name'], PATHINFO_FILENAME)));
                $t = preg_replace('/^(.{0,100}).*$/us', '$1', $t !== '' ? $t : 'Photo') ?? 'Photo';
                kund_exec('INSERT INTO photos (title, caption, album_id, category_id, file_name, width, height, format, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [$t, count($stored) === 1 && $caption !== '' ? $caption : null, $albumId, $category['id'], $file, $w, $h, $format, $me['id']]);
                $ids[] = 'P-' . kund_db()->lastInsertId();
            }
            kund_audit('photos.uploaded', count($ids) . ' photo' . (count($ids) === 1 ? '' : 's'), ['category' => $category['name_en'], 'album' => $albumId ? 'yes' : 'unassigned']);
            return $ids;
        });
    } catch (Throwable $e) {
        foreach ($stored as $s) {
            kund_delete_image('photos', $s[0]);
        }
        throw $e;
    }
    return ['ids' => $ids, 'photos' => kund_photo_list()];
});
