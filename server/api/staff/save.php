<?php
/**
 * POST /api/staff/save {id?, name, username, role, active, password?} — add a staff member
 * (with a password) or edit one (name, username, role, active). Administrators only.
 * Refused: a username already taken; changing your own role or deactivating yourself; leaving
 * no active administrator. Deactivating signs that person out at once.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('system');
    $in = kund_input();
    $id = kund_staff_id($in['id'] ?? null);
    $name = kund_text($in, 'name', 120);
    $username = strtolower(kund_text($in, 'username', 60));
    $role = $in['role'] ?? '';
    $active = ($in['active'] ?? null) === true;
    if ($name === '') {
        kund_fail(422, 'name', 'Enter the full name.');
    }
    if (!preg_match('/^[a-z0-9._-]{3,60}$/', $username)) {
        kund_fail(422, 'username', 'The username needs 3–60 letters, digits, dots, dashes or underscores.');
    }
    if (!is_string($role) || !array_key_exists($role, KUND_ROLES)) {
        kund_fail(422, 'role', 'Choose a role.');
    }
    $password = is_string($in['password'] ?? null) ? $in['password'] : '';
    if (!$id && !kund_strong_password($password)) {
        kund_fail(422, 'weak', 'The password needs at least 8 characters, with a letter and a digit.');
    }

    $result = kund_tx(function () use ($me, $id, $name, $username, $role, $active, $password): array {
        $all = kund_db()->query('SELECT id, name, username, role, is_active FROM staff FOR UPDATE')->fetchAll();
        $current = null;
        foreach ($all as $s) {
            if ((int) $s['id'] === $id) {
                $current = $s;
            }
            if ($s['username'] === $username && (int) $s['id'] !== $id) {
                kund_fail(409, 'taken', 'That username is already taken.');
            }
        }
        if ($id && !$current) {
            kund_fail(404, 'not_found', 'That staff member no longer exists.');
        }
        if ($id === (int) $me['id'] && ($role !== 'admin' || !$active)) {
            kund_fail(409, 'self', "You can't deactivate yourself or remove your own administrator role.");
        }
        $admins = 0;
        foreach ($all as $s) {
            $isAdmin = (int) $s['id'] === $id ? ($role === 'admin' && $active) : ($s['role'] === 'admin' && (int) $s['is_active']);
            $admins += $isAdmin ? 1 : 0;
        }
        if ($admins < 1) {
            kund_fail(409, 'last_admin', 'At least one active administrator is required.');
        }
        if ($current) {
            kund_exec('UPDATE staff SET name = ?, username = ?, role = ?, is_active = ? WHERE id = ?', [$name, $username, $role, $active ? 1 : 0, $id]);
            $changes = [];
            foreach (['name' => $name, 'username' => $username, 'role' => $role] as $k => $v) {
                if ($current[$k] !== $v) {
                    $changes[$k] = $v;
                }
            }
            if ((bool) (int) $current['is_active'] !== $active) {
                $changes['active'] = $active;
            }
            kund_audit('staff.updated', 'S-' . $id, $changes ?: ['no changes' => true]);
            return ['id' => 'S-' . $id, 'created' => false];
        }
        kund_exec("INSERT INTO staff (name, username, role, is_active, password_hash, password_changed_at) VALUES (?, ?, ?, ?, ?, NOW())",
            [$name, $username, $role, $active ? 1 : 0, password_hash($password, PASSWORD_ARGON2ID)]);
        $newId = (int) kund_db()->lastInsertId();
        kund_audit('staff.created', 'S-' . $newId, ['username' => $username, 'role' => $role, 'active' => $active]);
        return ['id' => 'S-' . $newId, 'created' => true];
    });
    return $result + ['staff' => kund_staff_list()];
});
