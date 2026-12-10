<?php
/** POST /api/announcements/publish {id, published} — publish an announcement or move it back to draft (Event content; administrators). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('announcements');
    $in = kund_input();
    $id = kund_content_num($in['id'] ?? null, 'N');
    $published = ($in['published'] ?? null) === true;
    kund_tx(function () use ($me, $id, $published): void {
        $n = $id ? kund_row('SELECT title_en, is_published FROM announcements WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$n) {
            kund_fail(404, 'not_found', 'That announcement no longer exists.');
        }
        if ((bool) (int) $n['is_published'] !== $published) {
            kund_exec('UPDATE announcements SET is_published = ?, author_id = ?, updated_at = NOW() WHERE id = ?', [$published ? 1 : 0, $me['id'], $id]);
            kund_audit($published ? 'announcement.published' : 'announcement.unpublished', 'N-' . $id, ['title' => $n['title_en']]);
        }
    });
    return ['announcements' => kund_announcement_list(false)];
});
