<?php
/**
 * content.php — event content and the guest portal. Used by server/api/activities/*,
 * announcements/*, content/*, me/*, notices/* and dashboard/*.
 *
 *  - Programme activities and announcements are shared across event years (Phase 2 decision)
 *    and are edited by administrators only (Event content).
 *  - An activity of 3 hours or more is an "all evening" attraction; shorter ones are stage items.
 *  - The public sees only visible activities and published announcements, in English and Arabic.
 *  - Guests see their own pass, rank, attendance, family, prizes and congratulations messages.
 */

declare(strict_types=1);

const KUND_ACTIVITY_CATEGORIES = ['Ceremony', 'Performance', 'Heritage', 'Games', 'Talk', 'Food', 'Other'];

/** "A-12" / "N-12" → 12 (0 when it isn't that kind of ID). */
function kund_content_num(mixed $value, string $prefix): int
{
    return is_string($value) && preg_match('/^' . $prefix . '-(\d{1,9})$/', $value, $m) ? (int) $m[1] : 0;
}

function kund_activity_out(array $a): array
{
    return [
        'id' => 'A-' . $a['id'], 'titleEn' => $a['title_en'], 'titleAr' => $a['title_ar'] ?? '',
        'locEn' => $a['location_en'] ?? '', 'locAr' => $a['location_ar'] ?? '',
        'descEn' => $a['description_en'] ?? '', 'descAr' => $a['description_ar'] ?? '',
        'category' => $a['category'], 'date' => $a['activity_date'],
        'start' => substr((string) $a['start_time'], 0, 5), 'end' => $a['end_time'] === null ? '' : substr((string) $a['end_time'], 0, 5),
        'visible' => (bool) $a['is_visible'],
    ];
}

/** Activities in time order; $visibleOnly for the public programme. */
function kund_activity_list(bool $visibleOnly): array
{
    $rows = kund_db()->query('SELECT * FROM activities' . ($visibleOnly ? ' WHERE is_visible = 1' : '') . ' ORDER BY activity_date, start_time, id')->fetchAll();
    return array_map('kund_activity_out', $rows);
}

function kund_announcement_out(array $n, bool $staff): array
{
    $out = [
        'id' => 'N-' . $n['id'], 'titleEn' => $n['title_en'], 'titleAr' => $n['title_ar'] ?? '',
        'bodyEn' => $n['body_en'], 'bodyAr' => $n['body_ar'] ?? '', 'at' => kund_iso($n['updated_at']),
    ];
    if ($staff) {
        $out['published'] = (bool) $n['is_published'];
        $out['author'] = $n['author'] ?? '';
    }
    return $out;
}

/** Announcements, newest first; $publishedOnly for the public pages. */
function kund_announcement_list(bool $publishedOnly, int $limit = 200): array
{
    $rows = kund_db()->query('SELECT n.*, s.name AS author FROM announcements n LEFT JOIN staff s ON s.id = n.author_id' .
        ($publishedOnly ? ' WHERE n.is_published = 1' : '') . ' ORDER BY n.updated_at DESC, n.id DESC LIMIT ' . $limit)->fetchAll();
    return array_map(fn ($n) => kund_announcement_out($n, !$publishedOnly), $rows);
}

/** Years a guest attended: [year => 'checkin' | 'admin'], newest first. */
function kund_attended_years(int $guestId): array
{
    $years = [];
    $q = kund_db()->prepare('SELECT event_year FROM participation WHERE guest_id = ? AND checked_in_at IS NOT NULL');
    $q->execute([$guestId]);
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $y) {
        $years[(int) $y] = 'checkin';
    }
    $q = kund_db()->prepare('SELECT year FROM guest_attendance WHERE guest_id = ?');
    $q->execute([$guestId]);
    foreach ($q->fetchAll(PDO::FETCH_COLUMN) as $y) {
        $years[(int) $y] ??= 'admin';
    }
    krsort($years);
    return $years;
}
