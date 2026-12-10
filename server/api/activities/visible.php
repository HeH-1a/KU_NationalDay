<?php
/** POST /api/activities/visible {id, visible} — show or hide an activity on the public programme (Event content; administrators). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    kund_require_area('activities');
    $in = kund_input();
    $id = kund_content_num($in['id'] ?? null, 'A');
    $visible = ($in['visible'] ?? null) === true;
    kund_tx(function () use ($id, $visible): void {
        $a = $id ? kund_row('SELECT title_en, is_visible FROM activities WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$a) {
            kund_fail(404, 'not_found', 'That activity no longer exists.');
        }
        if ((bool) (int) $a['is_visible'] !== $visible) {
            kund_exec('UPDATE activities SET is_visible = ? WHERE id = ?', [$visible ? 1 : 0, $id]);
            kund_audit($visible ? 'activity.shown' : 'activity.hidden', 'A-' . $id, ['title' => $a['title_en']]);
        }
    });
    return ['activities' => kund_activity_list(false)];
});
