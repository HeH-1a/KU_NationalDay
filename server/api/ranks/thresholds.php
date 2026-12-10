<?php
/**
 * POST /api/ranks/thresholds {silver, gold, platinum, crystal} — the National Days attended
 * needed for each rank: whole numbers 1–100, each higher than the one before. Ranks are worked
 * out from these, so every guest's rank changes at once. Ceremony & ranks (administrators and
 * IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('settings.ranks');
    $in = kund_input();
    $v = [];
    foreach (['silver', 'gold', 'platinum', 'crystal'] as $k) {
        $n = $in[$k] ?? null;
        if (!is_int($n) || $n < 1 || $n > 100) {
            kund_fail(422, 'invalid', 'Use whole numbers from 1 to 100.');
        }
        $v[$k] = $n;
    }
    if (!($v['silver'] < $v['gold'] && $v['gold'] < $v['platinum'] && $v['platinum'] < $v['crystal'])) {
        kund_fail(422, 'order', 'Each rank must need more National Days than the one before.');
    }
    kund_tx(function () use ($me, $v): void {
        kund_exec("INSERT INTO settings (setting_key, value, updated_by) VALUES ('ranks', ?, ?)
                   ON DUPLICATE KEY UPDATE value = VALUES(value), updated_by = VALUES(updated_by)", [json_encode($v), $me['id']]);
        kund_audit('ranks.thresholds', null, $v);
    });
    return ['thresholds' => kund_rank_thresholds()];
});
