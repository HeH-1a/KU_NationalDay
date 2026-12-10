<?php
/**
 * GET /api/gallery/library — the staff Gallery library: every official photo, every album
 * (with photo counts and covers) and every category (with photo counts). Gallery library
 * (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('photos');
    return ['photos' => kund_photo_list(), 'albums' => kund_album_list(), 'categories' => kund_category_list()];
});
