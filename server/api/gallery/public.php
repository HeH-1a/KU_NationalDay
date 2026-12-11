<?php
/**
 * GET /api/gallery/public — the public Gallery page (and the home page preview): every official
 * album (names in English and Arabic, year, photo count, up to 3 cover photos; an empty album
 * says "No photos yet") and the Guest photos album (approved photos of every year, the active
 * one included; view only; sharers are never shown). No sign-in needed.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $albums = array_map(fn ($a) => array_intersect_key($a, array_flip(['id', 'nameEn', 'nameAr', 'year', 'themed', 'photos', 'cover'])), kund_album_list());
    $guest = kund_public_guest_photos();
    return ['albums' => $albums, 'guest' => ['photos' => count($guest), 'cover' => array_map(fn ($p) => $p['id'], array_slice($guest, 0, 3))]];
});
