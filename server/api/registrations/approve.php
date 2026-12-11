<?php
/**
 * POST /api/registrations/approve {id: "R-12", linkTo: "G-1001" | "new"} — approve a waiting
 * application of the active event year. People section (administrators and IT Desk).
 *
 * Everything below is saved together or not at all (one transaction):
 *  - "new": the applicant gets a new Guest ID, signs in with the password from the application
 *    (their university email or mobile number), and each family member gets a new Guest ID
 *    linked to them.
 *  - "G-…": a returning guest (same email or mobile number, chosen by staff) keeps their Guest ID
 *    and their own password; family members already on that account (same name) keep theirs,
 *    any other family member gets a new Guest ID.
 * When account holders share the applicant's email or mobile number, linkTo must say which:
 * the server never creates a second Guest ID for a returning guest by accident. A different
 * person can't use an email that already belongs to a guest (one guest per email address).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('registrations');
    $in = kund_input();
    $id = kund_reg_num($in['id'] ?? null);
    $choice = $in['linkTo'] ?? null;
    $linkTo = $choice === 'new' ? 0 : kund_guest_num($choice);
    if (!$id) {
        kund_fail(404, 'not_found', 'Application not found.');
    }

    $result = kund_tx(function () use ($me, $id, $choice, $linkTo): array {
        $r = kund_row('SELECT * FROM registrations WHERE id = ? FOR UPDATE', [$id]);
        if (!$r) {
            kund_fail(404, 'not_found', 'Application not found.');
        }
        if ((int) $r['event_year'] !== kund_active_year()) {
            kund_fail(409, 'past_year', "You're viewing a past event. Its records can't be changed.");
        }
        if ($r['status'] !== 'pending') {
            kund_fail(409, 'decided', 'This application has already been decided.');
        }
        $email = (string) ($r['email'] ?? '');
        $matches = array_map(fn ($m) => kund_guest_num($m['id']), kund_same_contact((string) ($r['phone'] ?? ''), $email));
        if ($matches && $choice !== 'new' && !$linkTo) {
            kund_fail(409, 'choose', 'Choose whether this is the same person as an existing guest.');
        }
        if ($linkTo && !in_array($linkTo, $matches, true)) {
            kund_fail(409, 'link', "That guest doesn't share this applicant's email or mobile number.");
        }

        $family = kund_db()->prepare('SELECT id, position, name FROM registration_family WHERE registration_id = ? ORDER BY position FOR UPDATE');
        $family->execute([$id]);
        $family = $family->fetchAll();
        $created = [];
        $kept = [];

        if ($linkTo) {
            $holder = kund_row('SELECT id, parent_id FROM guests WHERE id = ? FOR UPDATE', [$linkTo]);
            if (!$holder || $holder['parent_id'] !== null) {
                kund_fail(409, 'link', "That guest doesn't share this applicant's email or mobile number.");
            }
            $holderId = $linkTo;
            $kept[] = 'G-' . $holderId;
        } else {
            $owner = kund_email_owner($email);
            if ($owner) {
                kund_fail(409, 'email_taken', 'This email already belongs to another guest. Choose that guest if it is the same person, or reject the application.', ['detail' => 'G-' . $owner['id']]);
            }
            $holderId = kund_guest_insert(
                ['name' => $r['name'], 'category' => $r['type'], 'phone' => $r['phone'], 'email' => $email, 'source' => 'online'],
                $r['password_hash'], false
            );
            $created[] = 'G-' . $holderId;
        }

        // Family members: keep a linked account's own family member with the same name, else a new Guest ID
        $own = [];
        if ($linkTo) {
            $q = kund_db()->prepare('SELECT id, name FROM guests WHERE parent_id = ? ORDER BY id FOR UPDATE');
            $q->execute([$holderId]);
            $own = $q->fetchAll();
        }
        foreach ($family as $f) {
            $childId = 0;
            foreach ($own as $k => $o) {
                if (strtolower(trim($o['name'])) === strtolower(trim($f['name']))) {
                    $childId = (int) $o['id'];
                    unset($own[$k]);
                    $kept[] = 'G-' . $childId;
                    break;
                }
            }
            if (!$childId) {
                $childId = kund_guest_insert(
                    ['name' => $f['name'], 'category' => $r['type'], 'parent' => $holderId, 'source' => 'online'],
                    null, false
                );
                $created[] = 'G-' . $childId;
            }
            kund_exec('UPDATE registration_family SET guest_id = ? WHERE id = ?', [$childId, $f['id']]);
        }

        // Registering counts as attending: everyone on the application is checked in for the year
        // (grand prize draw for the account holder, attendance and rank for all). Inactive guests are skipped.
        $ids = array_merge([$holderId], array_map(fn ($g) => kund_guest_num($g), array_merge($created, $kept)));
        foreach (array_unique($ids) as $gid) {
            if (kund_row('SELECT 1 FROM guests WHERE id = ? AND is_active = 1', [$gid])) {
                kund_check_in($gid, (int) $r['event_year'], (int) $me['id']);
            }
        }

        kund_exec("UPDATE registrations SET status = 'approved', reviewed_by = ?, reviewed_at = NOW(), reason = NULL, guest_id = ? WHERE id = ?",
            [$me['id'], $holderId, $id]);
        kund_audit('registration.approved', 'R-' . $id, array_filter(['kept' => $kept, 'created' => $created]));
        return ['created' => $created, 'kept' => $kept];
    });

    $row = kund_row(KUND_REG_SELECT . ' WHERE r.id = ?', [$id]);
    return $result + ['registration' => kund_reg_out($row, kund_reg_family([$id])[$id] ?? [])];
});
