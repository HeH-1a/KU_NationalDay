<?php
/**
 * POST /api/photos/save (multipart form) — edit an official photo: id, title (required),
 * caption, album (empty = unassigned), category, and optionally file (a new image that replaces
 * the old one). Gallery library (administrators and IT Desk).
 *
 * Category rule: a photo that has a category must keep one. A photo whose category was deleted
 * may be saved without one (staff choose later); choosing one clears the "deleted" note.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('photos');
    $id = kund_photo_num($_POST['id'] ?? null, 'P');
    $title = kund_text($_POST, 'title', 100);
    $caption = kund_text($_POST, 'caption', 300);
    if ($title === '') {
        kund_fail(422, 'title', 'Enter a title.');
    }
    $category = ($_POST['category'] ?? '') === '' ? null : kund_by_slug('categories', $_POST['category']);
    if (($_POST['category'] ?? '') !== '' && !$category) {
        kund_fail(422, 'category', 'Choose a category.');
    }
    $album = ($_POST['album'] ?? '') === '' ? null : kund_by_slug('albums', $_POST['album']);
    if (($_POST['album'] ?? '') !== '' && !$album) {
        kund_fail(422, 'album', 'That album no longer exists.');
    }
    $files = kund_uploaded_files('file');
    $new = $files ? kund_store_image($files[0], 'photos') : null;
    $old = null;
    try {
        kund_tx(function () use ($id, $title, $caption, $category, $album, $new, &$old): void {
            $p = $id ? kund_row('SELECT * FROM photos WHERE id = ? FOR UPDATE', [$id]) : null;
            if (!$p) {
                kund_fail(404, 'not_found', 'That photo no longer exists.');
            }
            if (!$category && $p['category_id'] !== null) {
                kund_fail(422, 'category', 'Choose a category.');
            }
            kund_exec('UPDATE photos SET title = ?, caption = ?, album_id = ?, category_id = ? WHERE id = ?',
                [$title, $caption ?: null, $album ? $album['id'] : null, $category ? $category['id'] : null, $id]);
            if ($category) {
                kund_exec('UPDATE photos SET deleted_category_name = NULL, deleted_category_at = NULL WHERE id = ?', [$id]);
            }
            if ($new) {
                [$file, $w, $h, $format] = $new;
                kund_exec('UPDATE photos SET file_name = ?, width = ?, height = ?, format = ?, uploaded_at = NOW() WHERE id = ?', [$file, $w, $h, $format, $id]);
                $old = $p['file_name'];
            }
            kund_audit('photo.updated', 'P-' . $id, array_filter(['title' => $title, 'image replaced' => $new ? true : null,
                'new category chosen' => $category && $p['category_id'] === null ? true : null]));
        });
    } catch (Throwable $e) {
        if ($new) {
            kund_delete_image('photos', $new[0]);
        }
        throw $e;
    }
    kund_delete_image('photos', $old);                   // the replaced image (after the save succeeded)
    return ['ok' => true];
});
