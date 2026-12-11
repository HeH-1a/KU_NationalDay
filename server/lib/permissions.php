<?php
/**
 * permissions.php — what each staff role may do, checked by the server on every request.
 *
 * Two roles (the same list as the staff menu in js/admin/access.js):
 *   admin   Administrator: everything.
 *   itdesk  IT Desk: every section except Event content and System — Overview, Event desks,
 *           Ceremony & ranks, People, Gallery library.
 * Sections turned off for now (IT Desk results, Awards) are refused for every role.
 *
 * An API file asks for an "area" (a section's data): kund_require_area('guests') returns the
 * signed-in staff member, or stops with 401 (signed out) / 403 (role not allowed, logged).
 */

declare(strict_types=1);

const KUND_ROLES = ['admin' => 'Administrator', 'itdesk' => 'IT Desk'];

/** Areas IT Desk may use (everything else is admin only). */
const KUND_ITDESK_AREAS = [
    'dashboard', 'reception',                                    // Overview, Event desks
    'draws', 'winners', 'settings.ranks',                        // Ceremony & ranks (not draws.redo: administrators only)
    'registrations', 'guests',                                   // People
    'photos', 'albums', 'categories', 'guest_photos',            // Gallery library, Photo approval
];

/** Sections turned off for now (not deleted): refused for every role. */
const KUND_SECTIONS_OFF = ['it-desk', 'awards'];

function kund_can(string $role, string $area): bool
{
    if (in_array($area, KUND_SECTIONS_OFF, true)) {
        return false;
    }
    if ($role === 'admin') {
        return true;
    }
    return $role === 'itdesk' && in_array($area, KUND_ITDESK_AREAS, true);
}

/** The signed-in staff member, if their role may use $area. */
function kund_require_area(string $area): array
{
    $staff = kund_require_staff();
    if (!kund_can($staff['role'], $area)) {
        kund_audit('staff.access_denied', $area, null);
        kund_fail(403, 'forbidden', in_array($area, KUND_SECTIONS_OFF, true)
            ? "That section isn't available at the moment."
            : "Your role can't make this change.");
    }
    return $staff;
}
