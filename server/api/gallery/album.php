<?php
/**
 * GET /api/gallery/album?id=<album ID>|guests — one public album: its names, its photos (title,
 * caption, category, size) newest first, and the categories used in it (for the filter chips).
 * id=guests: the Guest photos album (approved photos of every year, the active one included; no
 * categories, never the sharer; view only). No sign-in needed.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $id = $_GET['id'] ?? '';
    if ($id === 'guests') {
        $photos = array_map(fn ($p) => ['id' => $p['id'], 'title' => $p['title'], 'caption' => $p['caption']], kund_public_guest_photos());
        return ['album' => ['id' => 'guests', 'nameEn' => 'Guest photos', 'nameAr' => 'صور الضيوف', 'year' => null], 'categories' => [], 'photos' => $photos];
    }
    $album = kund_by_slug('albums', $id);
    if (!$album) {
        kund_fail(404, 'not_found', 'Album not found.');
    }
    $q = kund_db()->prepare(
        'SELECT p.id, p.title, p.caption, p.width, p.height, c.slug, c.name_en, c.name_ar
           FROM photos p LEFT JOIN categories c ON c.id = p.category_id WHERE p.album_id = ? ORDER BY p.uploaded_at DESC, p.id DESC'
    );
    $q->execute([$album['id']]);
    $photos = [];
    $cats = [];
    foreach ($q->fetchAll() as $p) {
        $photos[] = ['id' => 'P-' . $p['id'], 'title' => $p['title'], 'caption' => $p['caption'] ?? '', 'category' => $p['slug'],
            'width' => (int) $p['width'], 'height' => (int) $p['height']];
        if ($p['slug'] !== null) {
            $cats[$p['slug']] = ['id' => $p['slug'], 'nameEn' => $p['name_en'], 'nameAr' => $p['name_ar']];
        }
    }
    return [
        'album' => ['id' => $album['slug'], 'nameEn' => $album['name_en'], 'nameAr' => $album['name_ar'], 'year' => $album['year'] === null ? null : (int) $album['year']],
        'categories' => array_values($cats),
        'photos' => $photos,
    ];
});
