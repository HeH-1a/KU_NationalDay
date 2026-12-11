<?php
/**
 * gallery.php — the Gallery: official photos (albums, categories), guest photos (consent,
 * approval) and the image files. Used by server/api/gallery/*, photos/*, albums/*,
 * categories/*, guest-photos/*, my-photos/* and media/*.
 *
 * Image files (storage/uploads, never served directly):
 *  - Only JPG, PNG or WebP, up to 4 MB and 40 megapixels. The real type is checked from the
 *    file's contents (fileinfo + the image reader), never from its name.
 *  - Every image is re-saved by the server (GD): turned upright, at most 2000 px, plus a
 *    480 px thumbnail. Re-saving removes everything hidden in the file — location (GPS),
 *    camera details and any other embedded data.
 *  - Files get random names; the database keeps the name. Pictures are sent through
 *    /api/media/photo and /api/media/guest, which check who may see each one.
 */

declare(strict_types=1);

const KUND_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
const KUND_IMAGE_MAX_PIXELS = 40000000;
const KUND_IMAGE_MAX_SIDE = 2000;
const KUND_THUMB_SIDE = 480;
const KUND_IMAGE_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
const KUND_CONSENT_VERSION = 'photo-consent-2026-1';
const KUND_GUEST_MAX_FILES = 10;
const KUND_STAFF_MAX_FILES = 20;

/** Folder for "photos" (official) or "guest" images. */
function kund_upload_dir(string $kind): string
{
    $dir = dirname(__DIR__, 2) . '/storage/uploads/' . ($kind === 'guest' ? 'guest' : 'photos');
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('Upload folder could not be created');
    }
    return $dir;
}

/** The uploaded files of one form field as a list of [name, type, tmp_name, error, size]. */
function kund_uploaded_files(string $field): array
{
    $f = $_FILES[$field] ?? null;
    if (!is_array($f) || !isset($f['tmp_name'])) {
        return [];
    }
    if (!is_array($f['tmp_name'])) {
        return [$f];
    }
    $out = [];
    foreach (array_keys($f['tmp_name']) as $i) {
        $out[] = ['name' => $f['name'][$i] ?? '', 'type' => $f['type'][$i] ?? '', 'tmp_name' => $f['tmp_name'][$i], 'error' => $f['error'][$i], 'size' => $f['size'][$i]];
    }
    return $out;
}

/**
 * The uploaded files of $field, or stop: none chosen, more than $max, or a request so large the
 * server dropped it (then PHP gives no files at all — say why instead of "choose a photo").
 */
function kund_require_files(string $field, int $max, string $tooMany): array
{
    $files = kund_uploaded_files($field);
    if (!$files) {
        $length = (int) ($_SERVER['CONTENT_LENGTH'] ?? 0);
        if ($length > 0 && empty($_FILES)) {
            kund_fail(413, 'too_big', 'The photos are too large. Each one can be up to 4 MB.');
        }
        kund_fail(422, 'no_files', 'Choose at least one photo first.');
    }
    if (count($files) > $max) {
        kund_fail(422, 'too_many', $tooMany);
    }
    return $files;
}

/** Orientation (1–8) from a JPEG's EXIF data, read directly (no exif extension needed). */
function kund_jpeg_orientation(string $path): int
{
    $data = (string) file_get_contents($path, false, null, 0, 131072);
    $pos = 2;
    while ($pos + 4 < strlen($data) && $data[$pos] === "\xFF") {
        $marker = ord($data[$pos + 1]);
        $len = unpack('n', substr($data, $pos + 2, 2))[1];
        if ($marker === 0xE1 && substr($data, $pos + 4, 6) === "Exif\0\0") {
            $tiff = substr($data, $pos + 10, $len - 8);
            $le = substr($tiff, 0, 2) === 'II';
            $u16 = fn ($o) => strlen($tiff) >= $o + 2 ? unpack($le ? 'v' : 'n', substr($tiff, $o, 2))[1] : 0;
            $u32 = fn ($o) => strlen($tiff) >= $o + 4 ? unpack($le ? 'V' : 'N', substr($tiff, $o, 4))[1] : 0;
            $ifd = $u32(4);
            $count = $u16($ifd);
            for ($i = 0; $i < $count && $i < 200; $i++) {
                $e = $ifd + 2 + $i * 12;
                if ($u16($e) === 0x0112) {
                    $v = $u16($e + 8);
                    return $v >= 1 && $v <= 8 ? $v : 1;
                }
            }
            return 1;
        }
        if ($marker === 0xDA || $len < 2) {
            break;                                     // image data starts: no EXIF before it
        }
        $pos += 2 + $len;
    }
    return 1;
}

/** Turn a GD image upright for an EXIF orientation (2–8; 1 = already upright). */
function kund_upright(GdImage $img, int $orientation): GdImage
{
    $rotate = fn (int $deg) => imagerotate($img, $deg, 0) ?: $img;   // GD turns counter-clockwise
    switch ($orientation) {
        case 2: imageflip($img, IMG_FLIP_HORIZONTAL); return $img;
        case 3: return $rotate(180);
        case 4: imageflip($img, IMG_FLIP_VERTICAL); return $img;
        case 5: $img = $rotate(-90); imageflip($img, IMG_FLIP_HORIZONTAL); return $img;
        case 6: return $rotate(-90);
        case 7: $img = $rotate(90); imageflip($img, IMG_FLIP_HORIZONTAL); return $img;
        case 8: return $rotate(90);
    }
    return $img;
}

/** A copy of $img that fits in $side × $side (never enlarged). */
function kund_fit(GdImage $img, int $side): GdImage
{
    $w = imagesx($img);
    $h = imagesy($img);
    $scale = min(1, $side / max($w, $h));
    $nw = max(1, (int) round($w * $scale));
    $nh = max(1, (int) round($h * $scale));
    $out = imagecreatetruecolor($nw, $nh);
    imagealphablending($out, false);
    imagesavealpha($out, true);
    imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
    imagecopyresampled($out, $img, 0, 0, 0, 0, $nw, $nh, $w, $h);
    return $out;
}

/** Save $img as $format to $path (re-encoding: nothing from the original file is kept). */
function kund_write_image(GdImage $img, string $format, string $path): void
{
    $ok = match ($format) {
        'png'  => imagepng($img, $path, 6),
        'webp' => imagewebp($img, $path, 82),
        default => imagejpeg($img, $path, 85),
    };
    if (!$ok) {
        throw new RuntimeException('Image could not be saved');
    }
}

/**
 * Check one uploaded image and store it (re-saved, resized, with a thumbnail).
 * → [file_name, width, height, format, bytes]. Stops with 422 when the file isn't accepted.
 */
function kund_store_image(array $file, string $kind): array
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_INI_SIZE || ($file['error'] ?? 0) === UPLOAD_ERR_FORM_SIZE
        || (int) ($file['size'] ?? 0) > KUND_IMAGE_MAX_BYTES) {
        kund_fail(422, 'too_big', 'The image must be JPG, PNG or WebP, up to 4 MB.', ['detail' => (string) ($file['name'] ?? '')]);
    }
    if (($file['error'] ?? 1) !== UPLOAD_ERR_OK || !is_uploaded_file((string) $file['tmp_name'])) {
        kund_fail(422, 'upload', 'The photo could not be uploaded. Please try again.');
    }
    $tmp = (string) $file['tmp_name'];
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($tmp) ?: '';
    $info = @getimagesize($tmp);
    if (!isset(KUND_IMAGE_TYPES[$mime]) || !$info || ($info['mime'] ?? '') !== $mime || $info[0] < 1 || $info[1] < 1) {
        kund_fail(422, 'type', 'The image must be JPG, PNG or WebP, up to 4 MB.', ['detail' => (string) ($file['name'] ?? '')]);
    }
    if ($info[0] * $info[1] > KUND_IMAGE_MAX_PIXELS) {
        kund_fail(422, 'pixels', 'The image is too large (over 40 megapixels).', ['detail' => (string) ($file['name'] ?? '')]);
    }
    $format = KUND_IMAGE_TYPES[$mime];
    $img = match ($format) {
        'png'  => @imagecreatefrompng($tmp),
        'webp' => @imagecreatefromwebp($tmp),
        default => @imagecreatefromjpeg($tmp),
    };
    if (!$img) {
        kund_fail(422, 'type', 'The image must be JPG, PNG or WebP, up to 4 MB.', ['detail' => (string) ($file['name'] ?? '')]);
    }
    if ($format === 'jpg') {
        $img = kund_upright($img, kund_jpeg_orientation($tmp));
    }
    $full = kund_fit($img, KUND_IMAGE_MAX_SIDE);
    $thumb = kund_fit($img, KUND_THUMB_SIDE);
    $dir = kund_upload_dir($kind);
    $name = bin2hex(random_bytes(16)) . '.' . $format;
    kund_write_image($full, $format, $dir . '/' . $name);
    kund_write_image($thumb, $format, $dir . '/' . kund_thumb_name($name));
    return [$name, imagesx($full), imagesy($full), $format, (int) filesize($dir . '/' . $name)];
}

function kund_thumb_name(string $name): string
{
    return preg_replace('/\.(jpg|png|webp)$/', '_t.$1', $name) ?? $name;
}

/** Remove an image and its thumbnail (missing files are ignored). */
function kund_delete_image(string $kind, ?string $name): void
{
    if (!$name || !preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', $name)) {
        return;
    }
    $dir = kund_upload_dir($kind);
    @unlink($dir . '/' . $name);
    @unlink($dir . '/' . kund_thumb_name($name));
}

/** Send an image file (not JSON). $public: may be cached by browsers. */
function kund_send_image(string $kind, string $name, bool $thumb, bool $public): never
{
    $path = kund_upload_dir($kind) . '/' . ($thumb ? kund_thumb_name($name) : $name);
    if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', $name, $m) || !is_file($path)) {
        kund_media_missing();
    }
    $type = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][$m[1]];
    header('Content-Type: ' . $type);
    header('Content-Length: ' . filesize($path));
    header('Cache-Control: ' . ($public ? 'public, max-age=86400' : 'private, no-store'));
    header('Content-Disposition: inline');
    readfile($path);
    exit;
}

function kund_media_missing(): never
{
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    echo 'Not found';
    exit;
}

/* ---------------------------------------------------------------- shapes for the pages */

/** "P-12" / "S-12" → 12 (0 when it isn't that kind of ID). */
function kund_photo_num(mixed $value, string $prefix = 'P'): int
{
    return is_string($value) && preg_match('/^' . $prefix . '-(\d{1,9})$/', $value, $m) ? (int) $m[1] : 0;
}

/** A readable size: "812 KB · JPG". */
function kund_size_text(?int $bytes, string $format): string
{
    return ($bytes ? round($bytes / 1024) . ' KB · ' : '') . strtoupper($format);
}

/** Every official photo (staff library), newest first. */
function kund_photo_list(): array
{
    $rows = kund_db()->query(
        'SELECT p.*, a.slug AS album_slug, c.slug AS category_slug, s.name AS uploader
           FROM photos p LEFT JOIN albums a ON a.id = p.album_id LEFT JOIN categories c ON c.id = p.category_id
           LEFT JOIN staff s ON s.id = p.uploaded_by ORDER BY p.uploaded_at DESC, p.id DESC'
    )->fetchAll();
    return array_map('kund_photo_out', $rows);
}

function kund_photo_out(array $p): array
{
    return [
        'id' => 'P-' . $p['id'], 'title' => $p['title'], 'caption' => $p['caption'] ?? '',
        'album' => $p['album_slug'] ?? null, 'category' => $p['category_slug'] ?? null,
        'deletedCategory' => $p['deleted_category_name'] ?? null, 'deletedAt' => kund_iso($p['deleted_category_at'] ?? null),
        'width' => (int) $p['width'], 'height' => (int) $p['height'], 'format' => $p['format'],
        'size' => kund_size_text(null, $p['format']) . ($p['width'] ? ' · ' . $p['width'] . '×' . $p['height'] : ''),
        'uploaded' => kund_iso($p['uploaded_at']), 'by' => $p['uploader'] ?? '',
    ];
}

/** Albums with their photo counts (and up to 3 cover photo IDs), newest year first. */
function kund_album_list(bool $publicOnly = false): array
{
    $rows = kund_db()->query('SELECT a.*, (SELECT COUNT(*) FROM photos p WHERE p.album_id = a.id) AS n FROM albums a ORDER BY a.year IS NULL, a.year DESC, a.name_en')->fetchAll();
    $out = [];
    foreach ($rows as $a) {
        $q = kund_db()->prepare('SELECT id FROM photos WHERE album_id = ? ORDER BY uploaded_at DESC, id DESC LIMIT 3');
        $q->execute([$a['id']]);
        $cats = kund_db()->prepare('SELECT COUNT(DISTINCT category_id) FROM photos WHERE album_id = ? AND category_id IS NOT NULL');
        $cats->execute([$a['id']]);
        $out[] = [
            'id' => $a['slug'], 'nameEn' => $a['name_en'], 'nameAr' => $a['name_ar'], 'year' => $a['year'] === null ? null : (int) $a['year'],
            'themed' => (bool) $a['is_themed'], 'photos' => (int) $a['n'], 'categories' => (int) $cats->fetchColumn(),
            'cover' => array_map(fn ($id) => 'P-' . $id, $q->fetchAll(PDO::FETCH_COLUMN)),
        ];
    }
    return $out;
}

/** Categories with their photo counts. */
function kund_category_list(): array
{
    $rows = kund_db()->query('SELECT c.*, (SELECT COUNT(*) FROM photos p WHERE p.category_id = c.id) AS n FROM categories c ORDER BY c.name_en')->fetchAll();
    return array_map(fn ($c) => ['id' => $c['slug'], 'nameEn' => $c['name_en'], 'nameAr' => $c['name_ar'], 'photos' => (int) $c['n']], $rows);
}

/** An album or category row by its slug (or null). */
function kund_by_slug(string $table, mixed $slug): ?array
{
    if (!is_string($slug) || !preg_match('/^[a-z0-9-]{1,60}$/', $slug)) {
        return null;
    }
    return kund_row('SELECT * FROM ' . ($table === 'albums' ? 'albums' : 'categories') . ' WHERE slug = ?', [$slug]);
}

/** A new slug from an English name, unique in $table ("night-market", "night-market-2"). */
function kund_new_slug(string $table, string $name): string
{
    $base = trim((string) preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-');
    $base = substr($base !== '' ? $base : 'item', 0, 50);
    $slug = $base;
    for ($n = 2; kund_by_slug($table, $slug); $n++) {
        $slug = $base . '-' . $n;
    }
    return $slug;
}

/** One guest photo → the shape the pages use. $withGuest: staff only (never public). */
function kund_guest_photo_out(array $p, bool $withGuest): array
{
    $out = [
        'id' => 'S-' . $p['id'], 'title' => $p['title'] ?? '', 'caption' => $p['caption'] ?? '', 'year' => (int) $p['year_label'],
        'status' => $p['status'], 'reason' => $p['reason'] ?? '', 'at' => kund_iso($p['uploaded_at']),
    ];
    if ($withGuest) {
        $out['guest'] = 'G-' . $p['guest_id'];
        $out['name'] = $p['guest_name'] ?? '';
    }
    return $out;
}

/** Approved guest photos everyone may see (every year, the active one included), newest first.
 *  View only: the pages offer no download (user decision 2026-12-11). */
function kund_public_guest_photos(): array
{
    $q = kund_db()->prepare("SELECT * FROM guest_photos WHERE status = 'approved' ORDER BY uploaded_at DESC, id DESC");
    $q->execute();
    return array_map(fn ($p) => kund_guest_photo_out($p, false), $q->fetchAll());
}

/** Number of guest photos waiting for approval (staff menu badge). */
function kund_pending_guest_photos(): int
{
    return (int) kund_db()->query("SELECT COUNT(*) FROM guest_photos WHERE status = 'pending'")->fetchColumn();
}
