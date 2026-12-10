<?php
/**
 * GET /api/reception/find?q= — find a guest at the Reception desk (Event desks; administrators
 * and IT Desk). Returns every match, up to 9 (the desk lists them and staff choose — never the
 * first one silently):
 *  - a Guest ID ("G-1001", "g1001", "1001") → that guest; digits only with no such Guest ID
 *    are searched as a mobile number instead;
 *  - an exact email → that guest;
 *  - otherwise part of the name, or 4+ digits of the mobile number.
 * Each guest comes with the active year's check-in and the National Days attended (for the rank),
 * plus the rank thresholds.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('reception');
    $reply = fn (array $guests) => ['guests' => $guests, 'year' => kund_active_year(), 'thresholds' => kund_rank_thresholds()];
    $text = is_string($_GET['q'] ?? null) ? trim($_GET['q']) : '';
    if ($text === '' || strlen($text) > 190) {
        return $reply([]);
    }
    $id = kund_guest_num($text);
    if ($id) {
        $found = kund_desk_guests('g.id = ?', [$id]);
        if ($found || !preg_match('/^\d+$/', $text)) {
            return $reply($found);                       // "G-9999" with no such guest: nothing
        }
    }
    if (strpos($text, '@') !== false) {
        $found = kund_desk_guests('g.email = ?', [strtolower($text)]);
        if ($found) {
            return $reply($found);
        }
    }
    $digits = preg_replace('/\D/', '', $text) ?? '';
    $like = '%' . addcslashes($text, '%_\\') . '%';
    return $reply(strlen($digits) >= 4
        ? kund_desk_guests("(g.name LIKE ? OR REGEXP_REPLACE(COALESCE(g.phone, ''), '[^0-9]', '') LIKE ?)", [$like, '%' . $digits . '%'])
        : kund_desk_guests('g.name LIKE ?', [$like]));
});
