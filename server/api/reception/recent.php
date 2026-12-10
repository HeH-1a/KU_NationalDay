<?php
/**
 * GET /api/reception/recent — the 8 guests with the latest activity at the desk (registered or
 * checked in for the active year), newest first. Event desks (administrators and IT Desk).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('reception');
    return ['guests' => kund_desk_guests('1 = 1', [], 'GREATEST(g.created_at, COALESCE(p.checked_in_at, g.created_at)) DESC, g.id DESC', 8)];
});
