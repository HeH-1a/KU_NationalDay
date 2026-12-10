<?php
/** POST /api/activities/delete {id} — delete a programme activity (Event content; administrators). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('activities');
    $in = kund_input();
    $id = kund_content_num($in['id'] ?? null, 'A');
    kund_tx(function () use ($id): void {
        $a = $id ? kund_row('SELECT title_en FROM activities WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$a) {
            kund_fail(404, 'not_found', 'That activity no longer exists.');
        }
        kund_exec('DELETE FROM activities WHERE id = ?', [$id]);
        kund_audit('activity.deleted', 'A-' . $id, ['title' => $a['title_en']]);
    });
    return ['activities' => kund_activity_list(false)];
});
