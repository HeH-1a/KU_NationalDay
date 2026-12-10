<?php
/**
 * GET /api/registrations/form — what the public registration form needs: the university email
 * domains (Event settings) and whether applications are open (there is an active event year).
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    return ['domains' => kund_university_domains(), 'open' => kund_active_year() !== null, 'maxFamily' => KUND_MAX_FAMILY];
});
