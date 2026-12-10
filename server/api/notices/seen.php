<?php
/**
 * POST /api/notices/seen {id: "M-12"} — the signed-in guest closed a congratulations message
 * ("Awesome!"): it is not shown again. Only their own messages or their family members' award
 * messages.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_guest(true);
    $in = kund_input();
    $id = is_string($in['id'] ?? null) && preg_match('/^M-(\d{1,15})$/', $in['id'], $m) ? (int) $m[1] : 0;
    $changed = $id ? kund_exec(
        "UPDATE notifications n JOIN guests g ON g.id = n.guest_id SET n.seen_at = NOW()
          WHERE n.id = ? AND n.seen_at IS NULL AND (n.guest_id = ? OR (n.type = 'award' AND g.parent_id = ?))",
        [$id, $me['id'], $me['id']]
    ) : 0;
    if ($changed) {
        // A grand prize message: the Winners page shows the prize as seen
        kund_exec('UPDATE winners w JOIN notifications n ON n.winner_id = w.id SET w.seen_at = COALESCE(w.seen_at, NOW()) WHERE n.id = ?', [$id]);
    }
    return ['ok' => true, 'changed' => $changed];
});
