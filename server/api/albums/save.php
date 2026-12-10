<?php
/**
 * POST /api/albums/save {id?, nameEn, nameAr, year} — add or edit a gallery album. Gallery
 * library (administrators and IT Desk). The English name must be unique (any letter case);
 * an album named "National Day <year>" is a yearly album, any other name a themed one.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('albums');
    $in = kund_input();
    $en = kund_text($in, 'nameEn', 120);
    $ar = kund_text($in, 'nameAr', 120);
    $year = filter_var($in['year'] ?? null, FILTER_VALIDATE_INT);
    if ($en === '') {
        kund_fail(422, 'name', 'Enter the album name.');
    }
    if (!is_int($year) || $year < 2000 || $year > 2100) {
        kund_fail(422, 'year', 'Enter a year from 2000 to 2100.');
    }
    $editing = ($in['id'] ?? '') !== '';
    $id = kund_tx(function () use ($in, $en, $ar, $year, $editing): string {
        $album = $editing ? kund_by_slug('albums', $in['id']) : null;
        if ($editing && !$album) {
            kund_fail(404, 'not_found', 'That album no longer exists.');
        }
        $clash = kund_row('SELECT slug FROM albums WHERE LOWER(name_en) = LOWER(?) AND id <> ?', [$en, $album ? $album['id'] : 0]);
        if ($clash) {
            kund_fail(409, 'taken', 'An album with that name already exists.');
        }
        $themed = preg_match('/^National Day \d{4}$/i', $en) ? 0 : 1;
        if ($album) {
            kund_exec('UPDATE albums SET name_en = ?, name_ar = ?, year = ?, is_themed = ? WHERE id = ?', [$en, $ar, $year, $themed, $album['id']]);
            kund_audit('album.updated', $album['slug'], ['name' => $en]);
            return $album['slug'];
        }
        $slug = kund_new_slug('albums', $en);
        kund_exec('INSERT INTO albums (slug, name_en, name_ar, year, is_themed) VALUES (?, ?, ?, ?, ?)', [$slug, $en, $ar, $year, $themed]);
        kund_audit('album.created', $slug, ['name' => $en]);
        return $slug;
    });
    return ['id' => $id, 'created' => !$editing, 'albums' => kund_album_list()];
});
