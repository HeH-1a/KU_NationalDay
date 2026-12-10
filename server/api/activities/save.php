<?php
/**
 * POST /api/activities/save {id?, titleEn, titleAr, locEn, locAr, descEn, descAr, category, date,
 * start, end, visible} — add or edit a programme activity (Event content; administrators).
 * English title, date and start time are required; the end time must be after the start.
 * An Arabic title is optional (the staff list flags "Missing Arabic").
 */
declare(strict_types=1);
require __DIR__ . '/../../lib/bootstrap.php';

kund_run(function (): array {
    kund_method('POST');
    $me = kund_require_area('activities');
    $in = kund_input();
    $v = [
        'title_en' => kund_text($in, 'titleEn', 120), 'title_ar' => kund_text($in, 'titleAr', 120),
        'location_en' => kund_text($in, 'locEn', 80), 'location_ar' => kund_text($in, 'locAr', 80),
        'description_en' => kund_text($in, 'descEn', 500), 'description_ar' => kund_text($in, 'descAr', 500),
    ];
    if ($v['title_en'] === '') {
        kund_fail(422, 'title', 'Enter the English title.');
    }
    $category = $in['category'] ?? '';
    if (!is_string($category) || !in_array($category, KUND_ACTIVITY_CATEGORIES, true)) {
        kund_fail(422, 'category', 'Choose a category.');
    }
    $date = kund_text($in, 'date', 10);
    $d = DateTime::createFromFormat('!Y-m-d', $date);
    if (!$d || $d->format('Y-m-d') !== $date || (int) $d->format('Y') < 2000 || (int) $d->format('Y') > 2100) {
        kund_fail(422, 'date', 'Enter a valid date.');
    }
    $start = kund_text($in, 'start', 5);
    $end = kund_text($in, 'end', 5);
    $time = '/^([01]\d|2[0-3]):[0-5]\d$/';
    if (!preg_match($time, $start) || ($end !== '' && !preg_match($time, $end))) {
        kund_fail(422, 'time', 'Enter a valid time.');
    }
    if ($end !== '' && $end <= $start) {
        kund_fail(422, 'time', 'The end time must be after the start time.');
    }
    $visible = ($in['visible'] ?? true) === true;
    $id = kund_content_num($in['id'] ?? null, 'A');
    $saved = kund_tx(function () use ($id, $v, $category, $date, $start, $end, $visible): int {
        $args = [$v['title_en'], $v['title_ar'] ?: null, $v['location_en'] ?: null, $v['location_ar'] ?: null,
            $v['description_en'] ?: null, $v['description_ar'] ?: null, $category, $date, $start, $end !== '' ? $end : null, $visible ? 1 : 0];
        if ($id) {
            if (!kund_row('SELECT id FROM activities WHERE id = ? FOR UPDATE', [$id])) {
                kund_fail(404, 'not_found', 'That activity no longer exists.');
            }
            kund_exec('UPDATE activities SET title_en = ?, title_ar = ?, location_en = ?, location_ar = ?, description_en = ?, description_ar = ?,
                       category = ?, activity_date = ?, start_time = ?, end_time = ?, is_visible = ? WHERE id = ?', array_merge($args, [$id]));
            kund_audit('activity.updated', 'A-' . $id, ['title' => $v['title_en']]);
            return $id;
        }
        kund_exec('INSERT INTO activities (title_en, title_ar, location_en, location_ar, description_en, description_ar, category, activity_date, start_time, end_time, is_visible)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', $args);
        $new = (int) kund_db()->lastInsertId();
        kund_audit('activity.created', 'A-' . $new, ['title' => $v['title_en']]);
        return $new;
    });
    return ['id' => 'A-' . $saved, 'created' => !$id, 'activities' => kund_activity_list(false)];
});
