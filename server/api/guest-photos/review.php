<?php
/**
 * POST /api/guest-photos/review {id: "S-12", decision: "approve" | "reject", reason?} — approve a
 * guest photo (it joins the public Guest photos album once its year is no longer the active one;
 * the sharer is never shown) or reject it with an optional reason (up to 300 characters; the
 * guest sees it in My photos). A decision can be changed later. Gallery library (administrators
 * and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('guest_photos');
    $in = kund_input();
    $id = kund_photo_num($in['id'] ?? null, 'S');
    $decision = $in['decision'] ?? '';
    $reason = kund_text($in, 'reason', 300);
    if ($decision !== 'approve' && $decision !== 'reject') {
        kund_fail(422, 'invalid', 'This request is not valid.');
    }
    kund_tx(function () use ($me, $id, $decision, $reason): void {
        $p = $id ? kund_row('SELECT guest_id, status FROM guest_photos WHERE id = ? FOR UPDATE', [$id]) : null;
        if (!$p) {
            kund_fail(404, 'not_found', 'That photo no longer exists.');
        }
        $status = $decision === 'approve' ? 'approved' : 'rejected';
        kund_exec('UPDATE guest_photos SET status = ?, reason = ?, reviewed_by = ?, reviewed_at = NOW() WHERE id = ?',
            [$status, $status === 'rejected' && $reason !== '' ? $reason : null, $me['id'], $id]);
        kund_audit($status === 'approved' ? 'photo.approved' : 'photo.rejected', 'G-' . $p['guest_id'],
            array_filter(['photo' => 'S-' . $id, 'reason' => $status === 'rejected' ? ($reason ?: null) : null]));
    });
    return ['ok' => true];
});
