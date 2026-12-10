<?php
/**
 * POST /api/categories/save {id?, nameEn, nameAr} — add or rename a photo category. Every photo
 * using it shows the new name at once. The English name must be unique (any letter case).
 * Gallery library (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('categories');
    $in = kund_input();
    $en = kund_text($in, 'nameEn', 80);
    $ar = kund_text($in, 'nameAr', 80);
    if ($en === '') {
        kund_fail(422, 'name', 'Enter the category name.');
    }
    $editing = ($in['id'] ?? '') !== '';
    $id = kund_tx(function () use ($in, $en, $ar, $editing): string {
        $cat = $editing ? kund_by_slug('categories', $in['id']) : null;
        if ($editing && !$cat) {
            kund_fail(404, 'not_found', 'That category no longer exists.');
        }
        if (kund_row('SELECT id FROM categories WHERE LOWER(name_en) = LOWER(?) AND id <> ?', [$en, $cat ? $cat['id'] : 0])) {
            kund_fail(409, 'taken', 'A category with that name already exists.');
        }
        if ($cat) {
            kund_exec('UPDATE categories SET name_en = ?, name_ar = ? WHERE id = ?', [$en, $ar, $cat['id']]);
            kund_audit('category.updated', $cat['slug'], ['name' => $en]);
            return $cat['slug'];
        }
        $slug = kund_new_slug('categories', $en);
        kund_exec('INSERT INTO categories (slug, name_en, name_ar) VALUES (?, ?, ?)', [$slug, $en, $ar]);
        kund_audit('category.created', $slug, ['name' => $en]);
        return $slug;
    });
    return ['id' => $id, 'created' => !$editing, 'categories' => kund_category_list()];
});
