<?php
/**
 * GET /api/notices/list — congratulations messages the signed-in guest hasn't seen yet: their own
 * (grand prize, award) and their family members' award messages (family members can't sign in,
 * so the account holder sees them). Grand prize first, then their own award, then the family's.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $me = kund_require_guest(true);
    $q = kund_db()->prepare(
        "SELECT n.id, n.type, n.event_year, n.guest_id, g.name FROM notifications n JOIN guests g ON g.id = n.guest_id
          WHERE n.seen_at IS NULL AND (n.guest_id = ? OR (n.type = 'award' AND g.parent_id = ?))
          ORDER BY (n.guest_id = ?) DESC, (n.type = 'grand') DESC, n.id"
    );
    $q->execute([$me['id'], $me['id'], $me['id']]);
    return ['notices' => array_map(fn ($n) => [
        'id' => 'M-' . $n['id'], 'type' => $n['type'], 'year' => (int) $n['event_year'],
        'guest' => 'G-' . $n['guest_id'], 'name' => $n['name'], 'own' => (int) $n['guest_id'] === (int) $me['id'],
    ], $q->fetchAll())];
});
