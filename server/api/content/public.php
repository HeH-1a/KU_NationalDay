<?php
/**
 * GET /api/content/public — what the public pages show: the visible programme activities (in time
 * order, English and Arabic) and the 10 newest published announcements. No sign-in needed.
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    return ['activities' => kund_activity_list(true), 'announcements' => kund_announcement_list(true, 10)];
});
