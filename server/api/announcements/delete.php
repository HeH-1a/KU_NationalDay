<?php
/** POST /api/announcements/delete {id} — delete an announcement (Event content; administrators). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('announcements');
    $in = kund_input();
    $id = kund_content_num($in['id'] ?? null, 'N');
    kund_tx(function () use ($id): void {
        $n = $id ? kund_row('SELECT title_en FROM announcements WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$n) {
            kund_fail(404, 'not_found', 'That announcement no longer exists.');
        }
        kund_exec('DELETE FROM announcements WHERE id = ?', [$id]);
        kund_audit('announcement.deleted', 'N-' . $id, ['title' => $n['title_en']]);
    });
    return ['announcements' => kund_announcement_list(false)];
});
