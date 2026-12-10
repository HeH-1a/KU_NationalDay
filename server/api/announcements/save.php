<?php
/**
 * POST /api/announcements/save {id?, titleEn, titleAr, bodyEn, bodyAr, published} — add or edit an
 * announcement (Event content; administrators). English title and text are required (up to 120
 * and 1000 characters); Arabic is optional. Saving records who last edited it and when.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('announcements');
    $in = kund_input();
    $titleEn = kund_text($in, 'titleEn', 120);
    $titleAr = kund_text($in, 'titleAr', 120);
    $bodyEn = kund_text($in, 'bodyEn', 1000);
    $bodyAr = kund_text($in, 'bodyAr', 1000);
    $published = ($in['published'] ?? false) === true;
    if ($titleEn === '' || $bodyEn === '') {
        kund_fail(422, 'text', 'Enter the English title and text.');
    }
    $id = kund_content_num($in['id'] ?? null, 'N');
    $saved = kund_tx(function () use ($me, $id, $titleEn, $titleAr, $bodyEn, $bodyAr, $published): int {
        $args = [$titleEn, $titleAr ?: null, $bodyEn, $bodyAr ?: null, $published ? 1 : 0, $me['id']];
        if ($id) {
            if (!kund_row('SELECT id FROM announcements WHERE id = ? FOR UPDATE', [$id])) {
                kund_fail(404, 'not_found', 'That announcement no longer exists.');
            }
            kund_exec('UPDATE announcements SET title_en = ?, title_ar = ?, body_en = ?, body_ar = ?, is_published = ?, author_id = ?, updated_at = NOW() WHERE id = ?',
                array_merge($args, [$id]));
            kund_audit('announcement.updated', 'N-' . $id, ['title' => $titleEn, 'published' => $published]);
            return $id;
        }
        kund_exec('INSERT INTO announcements (title_en, title_ar, body_en, body_ar, is_published, author_id) VALUES (?, ?, ?, ?, ?, ?)', $args);
        $new = (int) kund_db()->lastInsertId();
        kund_audit('announcement.created', 'N-' . $new, ['title' => $titleEn, 'published' => $published]);
        return $new;
    });
    return ['id' => 'N-' . $saved, 'created' => !$id, 'announcements' => kund_announcement_list(false)];
});
