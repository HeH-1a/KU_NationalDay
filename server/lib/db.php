<?php
/**
 * db.php — the MySQL/MariaDB connection (PDO) and transactions.
 *
 *  - One connection per request, settings from .env (server/config.php).
 *  - Strict SQL mode (KUND_SQL_MODE) and Bahrain time (+03:00) on this connection only.
 *  - Real prepared statements (no emulation), errors as exceptions, rows as arrays.
 *  - kund_tx(fn): everything inside is saved together or not at all.
 */

declare(strict_types=1);

function kund_db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }
    $c = kund_config();
    try {
        $pdo = new PDO(
            sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['DB_HOST'], (int) $c['DB_PORT'], $c['DB_NAME']),
            $c['DB_USER'],
            $c['DB_PASS'],
            [
                PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
                PDO::ATTR_EMULATE_PREPARES   => false,
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                PDO::ATTR_STRINGIFY_FETCHES  => false,
            ]
        );
        $pdo->exec("SET SESSION sql_mode = '" . KUND_SQL_MODE . "', time_zone = '+03:00'");
    } catch (PDOException $e) {
        $pdo = null;
        error_log('[KU National Day API] database connection failed: ' . $e->getMessage());
        kund_fail(503, 'db_unavailable', 'The system is not available right now. Please try again shortly.');
    }
    return $pdo;
}

/** First row of a query, or null. */
function kund_row(string $sql, array $args = []): ?array
{
    $q = kund_db()->prepare($sql);
    $q->execute($args);
    $row = $q->fetch();
    return $row === false ? null : $row;
}

/** Run a statement; returns the number of rows changed. */
function kund_exec(string $sql, array $args = []): int
{
    $q = kund_db()->prepare($sql);
    $q->execute($args);
    return $q->rowCount();
}

/**
 * Run $fn inside one transaction: committed when it returns, rolled back if it throws.
 * Not nested: a transaction already open is reused.
 */
function kund_tx(callable $fn): mixed
{
    $pdo = kund_db();
    if ($pdo->inTransaction()) {
        return $fn($pdo);
    }
    $pdo->beginTransaction();
    try {
        $result = $fn($pdo);
        $pdo->commit();
        return $result;
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/** The active event year (null before installation finished). */
function kund_active_year(): ?int
{
    $row = kund_row('SELECT year FROM event_years WHERE is_active = 1');
    return $row ? (int) $row['year'] : null;
}
