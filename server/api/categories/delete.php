<?php
/**
 * POST /api/categories/delete {id} — delete a photo category. Its photos keep everything else
 * (album, title, image) and are left without a category; each remembers the deleted category's
 * name and when, so the photo editor can say which one was removed. Nothing is assigned
 * automatically. Gallery library (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('categories');
    $in = kund_input();
    $n = kund_tx(function () use ($in): int {
        $cat = kund_by_slug('categories', $in['id'] ?? null);
        if (!$cat) {
            kund_fail(404, 'not_found', 'That category no longer exists.');
        }
        $n = kund_exec('UPDATE photos SET category_id = NULL, deleted_category_name = ?, deleted_category_at = NOW() WHERE category_id = ?', [$cat['name_en'], $cat['id']]);
        kund_exec('DELETE FROM categories WHERE id = ?', [$cat['id']]);
        kund_audit('category.deleted', $cat['slug'], ['name' => $cat['name_en'], 'photos kept without a category' => $n]);
        return $n;
    });
    return ['kept' => $n, 'categories' => kund_category_list()];
});
