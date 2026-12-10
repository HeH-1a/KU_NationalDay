<?php
/** GET /api/announcements/list — every announcement, drafts too, newest first (Event content; administrators). */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    kund_require_area('announcements');
    return ['announcements' => kund_announcement_list(false)];
});
