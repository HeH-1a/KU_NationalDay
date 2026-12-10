<?php
/**
 * POST /api/albums/delete {id} — delete a gallery album. Its photos are kept in the library,
 * unassigned (never moved to another album and never deleted). Gallery library
 * (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('albums');
    $in = kund_input();
    $n = kund_tx(function () use ($in): int {
        $album = kund_by_slug('albums', $in['id'] ?? null);
        if (!$album) {
            kund_fail(404, 'not_found', 'That album no longer exists.');
        }
        $n = kund_exec('UPDATE photos SET album_id = NULL WHERE album_id = ?', [$album['id']]);
        kund_exec('DELETE FROM albums WHERE id = ?', [$album['id']]);
        kund_audit('album.deleted', $album['slug'], ['name' => $album['name_en'], 'photos now unassigned' => $n]);
        return $n;
    });
    return ['unassigned' => $n, 'albums' => kund_album_list()];
});
