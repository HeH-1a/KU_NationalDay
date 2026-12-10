<?php
/**
 * audit.php — the activity (audit) log. Every sign-in, refusal and change is one row in
 * audit_log: who (staff, guest or system), what (an action code such as "staff.signed_in"),
 * on what (a target such as "G-1001"), extra values as JSON, the time and the IP address.
 * Rows are only ever added, never edited.
 */

declare(strict_types=1);

/**
 * Add one row. The actor is the signed-in staff member, else the signed-in guest, else
 * $actor = ['type' => 'staff'|'guest'|'system', 'id' => ?int, 'name' => ?string].
 */
function kund_audit(string $action, ?string $target = null, mixed $detail = null, ?array $actor = null): void
{
    if ($actor === null) {
        $staff = $GLOBALS['kund_current_staff'] ?? null;
        $guest = $GLOBALS['kund_current_guest'] ?? null;
        $actor = $staff ? ['type' => 'staff', 'id' => (int) $staff['id'], 'name' => $staff['name']]
            : ($guest ? ['type' => 'guest', 'id' => (int) $guest['id'], 'name' => $guest['name']]
            : ['type' => 'system', 'id' => null, 'name' => null]);
    }
    $name = $actor['name'] ?? null;
    if (is_string($name)) {
        $name = preg_replace('/^(.{0,150}).*$/us', '$1', $name);
    }
    kund_exec(
        'INSERT INTO audit_log (actor_type, actor_id, actor_name, action, target, detail, ip) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
            $actor['type'],
            $actor['id'] ?? null,
            $name,
            substr($action, 0, 60),
            $target === null ? null : substr($target, 0, 40),
            $detail === null ? null : json_encode($detail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE),
            substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45) ?: null,
        ]
    );
}
