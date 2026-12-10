<?php
/**
 * GET /api/activity/list?action=… — the activity log, newest first (the latest 500 rows, or
 * the latest 500 of one action), and every action code that appears in it. Administrators only.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('system');
    $action = is_string($_GET['action'] ?? null) ? substr($_GET['action'], 0, 60) : '';
    $sql = "SELECT id, DATE_FORMAT(at, '%Y-%m-%dT%H:%i') AS at, actor_type, actor_name, action, target, detail FROM audit_log";
    $q = kund_db()->prepare($sql . ($action !== '' ? ' WHERE action = ?' : '') . ' ORDER BY id DESC LIMIT 500');
    $q->execute($action !== '' ? [$action] : []);
    $rows = array_map(fn ($r) => [
        'at' => $r['at'],
        'actor' => $r['actor_name'] ?? ($r['actor_type'] === 'system' ? 'System' : ''),
        'system' => $r['actor_type'] === 'system',
        'action' => $r['action'],
        'target' => $r['target'] ?? '',
        'detail' => kund_detail_text($r['detail']),
    ], $q->fetchAll());
    $actions = kund_db()->query('SELECT DISTINCT action FROM audit_log ORDER BY action')->fetchAll(PDO::FETCH_COLUMN);
    $total = (int) kund_db()->query('SELECT COUNT(*) FROM audit_log')->fetchColumn();
    return ['rows' => $rows, 'actions' => $actions, 'total' => $total];
});
