<?php
/**
 * GET /api/session — who is signed in on this browser, the CSRF token for later requests,
 * the active event year and its game limits (max games, wins needed for an award). Pages call it on load to confirm their saved sign-in.
 * For staff: pending.registrations = applications waiting in the active year (People) and
 * pending.photos = guest photos waiting for approval (Gallery) — the menu badges.
 */
declare(strict_types=1);
require __DIR__ . '/../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('GET');
    $staff = kund_staff();
    $guest = kund_guest();
    $games = kund_row('SELECT max_games, wins_needed FROM event_years WHERE is_active = 1');
    return [
        'csrf'  => kund_csrf(),
        'year'  => kund_active_year(),
        'games' => $games ? ['max' => (int) $games['max_games'], 'wins' => (int) $games['wins_needed']] : null,
        'staff' => $staff ? kund_staff_public($staff) : null,
        'guest' => $guest ? kund_guest_public($guest) : null,
        'pending' => $staff ? [
            'registrations' => kund_can($staff['role'], 'registrations') ? kund_pending_registrations() : 0,
            'photos' => kund_can($staff['role'], 'guest_photos') ? kund_pending_guest_photos() : 0,
        ] : null,
    ];
});
