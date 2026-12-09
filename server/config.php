<?php
/**
 * config.php — reads the server settings from the private ".env" file in the project root.
 *
 * Values from real environment variables win over ".env" (useful on a hosting server).
 * Nothing here is ever sent to the browser. See ".env.example" for the list of settings.
 */

declare(strict_types=1);

/** @return array<string,string> */
function kund_config(): array
{
    static $config = null;
    if ($config !== null) {
        return $config;
    }

    $defaults = [
        'APP_ENV'          => 'production',
        'FIRST_EVENT_YEAR' => '2026',
        'DB_HOST'          => '127.0.0.1',
        'DB_PORT'          => '3306',
        'DB_NAME'          => 'ku_national_day',
        'DB_USER'          => 'root',
        'DB_PASS'          => '',
    ];

    $file = kund_root() . '/.env';
    $values = [];
    if (is_file($file)) {
        foreach (file($file, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
            $line = trim($line);
            if ($line === '' || $line[0] === '#' || strpos($line, '=') === false) {
                continue;
            }
            [$key, $value] = array_map('trim', explode('=', $line, 2));
            if (strlen($value) >= 2 && ($value[0] === '"' || $value[0] === "'") && substr($value, -1) === $value[0]) {
                $value = substr($value, 1, -1);
            }
            $values[$key] = $value;
        }
    }

    $config = [];
    foreach ($defaults as $key => $default) {
        $env = getenv($key);
        $config[$key] = $env !== false ? (string) $env : ($values[$key] ?? $default);
    }
    return $config;
}

/**
 * SQL mode for every connection this project opens. Strict mode makes MySQL/MariaDB REFUSE a
 * value that breaks a rule (unknown role, text too long, bad date) instead of quietly changing
 * it. Set per connection only: the server-wide setting (used by other projects) is not touched.
 */
const KUND_SQL_MODE = 'STRICT_ALL_TABLES,NO_ZERO_IN_DATE,NO_ZERO_DATE,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

/** The project root folder (one level above server/). */
function kund_root(): string
{
    return dirname(__DIR__);
}
