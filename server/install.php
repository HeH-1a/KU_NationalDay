<?php
/**
 * install.php — creates the KU National Day database and the first administrator.
 *
 * Run once, from the project folder, in a terminal:
 *     php server/install.php
 *
 * What it does, in this order:
 *  1. Creates ".env" from ".env.example" if it doesn't exist yet (no passwords are written).
 *  2. Connects to MySQL/MariaDB with the settings in ".env".
 *  3. Checks the database named in DB_NAME: it must be new or completely empty. If it already
 *     has any table, or the name belongs to the server or another project, it stops before
 *     changing anything. It never drops, empties or changes existing data.
 *  4. Asks for the first administrator's name, username and password (typed by you, hidden
 *     on screen; only the hash is stored). Nothing has been created yet at this point.
 *  5. Creates the database (utf8mb4) and its tables (database/schema.sql), then the first
 *     active event year, the default settings and the administrator.
 *
 * Terminal only: the web server never runs this file (server/router.php blocks /server/).
 * For automated tests the administrator can be given in KUND_INSTALL_ADMIN_NAME,
 * KUND_INSTALL_ADMIN_USERNAME and KUND_INSTALL_ADMIN_PASSWORD (test values only).
 */

declare(strict_types=1);

require __DIR__ . '/config.php';

if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Forbidden');
}

function out(string $text = ''): void { fwrite(STDOUT, $text . PHP_EOL); }
function fail(string $text): never { fwrite(STDERR, PHP_EOL . 'Stopped: ' . $text . PHP_EOL); exit(1); }

function ask(string $question): string
{
    fwrite(STDOUT, $question);
    $line = fgets(STDIN);
    return $line === false ? '' : trim($line);
}

/** Read a password without showing it on screen (Windows: PowerShell; others: stty). */
function ask_hidden(string $question): string
{
    fwrite(STDOUT, $question);
    if (DIRECTORY_SEPARATOR === '\\') {
        $cmd = 'powershell -NoProfile -Command "$p = Read-Host -AsSecureString; '
             . '$b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($p); '
             . '[Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)"';
        $value = shell_exec($cmd);
        return is_string($value) ? rtrim($value, "\r\n") : '';
    }
    shell_exec('stty -echo');
    $line = fgets(STDIN);
    shell_exec('stty echo');
    fwrite(STDOUT, PHP_EOL);
    return $line === false ? '' : rtrim($line, "\r\n");
}

function strong_password(string $p): bool
{
    return strlen($p) >= 8 && preg_match('/[A-Za-z]/', $p) === 1 && preg_match('/\d/', $p) === 1;
}

/** Split schema.sql into statements (the file has no semicolons inside strings). */
function schema_statements(string $sql): array
{
    $sql = preg_replace('/^\s*--.*$/m', '', $sql) ?? '';
    return array_values(array_filter(array_map('trim', explode(';', $sql)), fn ($s) => $s !== ''));
}

out('KU National Day — database installer');
out(str_repeat('-', 40));

// 1. .env
$root = kund_root();
if (!is_file($root . '/.env')) {
    if (!copy($root . '/.env.example', $root . '/.env')) {
        fail('".env" could not be created. Copy ".env.example" to ".env" yourself and run this again.');
    }
    out('Created ".env" from ".env.example" (edit it if your database settings differ).');
}
$c = kund_config();

$name = $c['DB_NAME'];
if (!preg_match('/^[A-Za-z0-9_]{1,64}$/', $name)) {
    fail('DB_NAME may only use letters, digits and underscores.');
}
$protected = ['mysql', 'information_schema', 'performance_schema', 'sys', 'phpmyadmin', 'test', 'game_database'];
if (in_array(strtolower($name), $protected, true)) {
    fail('"' . $name . '" belongs to the database server or another project. Choose another DB_NAME in ".env".');
}
$year = (int) $c['FIRST_EVENT_YEAR'];
if ($year < 2000 || $year > 2100) {
    fail('FIRST_EVENT_YEAR must be a year between 2000 and 2100.');
}
$schema = schema_statements((string) file_get_contents($root . '/database/schema.sql'));
if (!$schema) {
    fail('database/schema.sql is missing or empty.');
}

// 2. Connect to the server (no database selected yet)
try {
    $pdo = new PDO(
        sprintf('mysql:host=%s;port=%d;charset=utf8mb4', $c['DB_HOST'], (int) $c['DB_PORT']),
        $c['DB_USER'],
        $c['DB_PASS'],
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
    );
} catch (PDOException $e) {
    fail('Could not connect to MySQL at ' . $c['DB_HOST'] . ':' . $c['DB_PORT'] . ' as "' . $c['DB_USER'] . '". '
        . 'Is MySQL running (XAMPP Control Panel → MySQL → Start)? Check DB_USER / DB_PASS in ".env".');
}
$pdo->exec("SET SESSION sql_mode = '" . KUND_SQL_MODE . "'");   // refuse bad values (this connection only)
out('Connected to ' . $pdo->query('SELECT VERSION()')->fetchColumn() . '.');

// 3. The database must be new or completely empty
$q = $pdo->prepare('SELECT COUNT(*) FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?');
$q->execute([$name]);
$dbExists = (int) $q->fetchColumn() > 0;
if ($dbExists) {
    $q = $pdo->prepare('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?');
    $q->execute([$name]);
    if ((int) $q->fetchColumn() > 0) {
        fail('The database "' . $name . '" already has tables. Nothing was changed. '
            . 'This installer never overwrites a database; it only installs into a new or empty one.');
    }
}

// 4. First administrator (nothing has been created yet)
out();
out('First administrator account');
$adminName = trim((string) (getenv('KUND_INSTALL_ADMIN_NAME') ?: ask('  Full name: ')));
$username = strtolower(trim((string) (getenv('KUND_INSTALL_ADMIN_USERNAME') ?: ask('  Username: '))));
if (preg_match('/^.{1,120}$/u', $adminName) !== 1) {          // 1–120 characters (no mbstring needed)
    fail('The full name is required (up to 120 characters). Nothing was created; run this again.');
}
if (!preg_match('/^[a-z0-9._-]{3,60}$/', $username)) {
    fail('The username needs 3–60 letters, digits, dots, dashes or underscores. Nothing was created; run this again.');
}
$password = (string) getenv('KUND_INSTALL_ADMIN_PASSWORD');
if ($password === '') {
    for ($try = 1; ; $try++) {
        $password = ask_hidden('  Password (8+ characters, a letter and a digit; hidden): ');
        if (!strong_password($password)) {
            out('  That password is too weak.');
        } elseif ($password !== ask_hidden('  Type the password again: ')) {
            out('  The passwords don\'t match.');
        } else {
            break;
        }
        if ($try >= 3) {
            fail('No valid password after 3 tries. Nothing was created; run this again.');
        }
    }
} elseif (!strong_password($password)) {
    fail('KUND_INSTALL_ADMIN_PASSWORD is too weak (8+ characters, a letter and a digit).');
}
$hash = password_hash($password, PASSWORD_ARGON2ID);
unset($password);

// 5. Create the database, the tables and the starting rows
if (!$dbExists) {
    $pdo->exec('CREATE DATABASE `' . $name . '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
    out('Created the database "' . $name . '".');
}
$pdo->exec('USE `' . $name . '`');
foreach ($schema as $i => $statement) {
    try {
        $pdo->exec($statement);
    } catch (PDOException $e) {
        fail('Creating the tables failed at statement ' . ($i + 1) . ': ' . $e->getMessage() . PHP_EOL
            . 'The database "' . $name . '" is half-installed and holds no data: delete it in phpMyAdmin and run this again.');
    }
}
$count = (int) $pdo->query('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()')->fetchColumn();
out('Created ' . $count . ' tables.');

try {
    $pdo->beginTransaction();
    $pdo->prepare('INSERT INTO event_years (year, is_active) VALUES (?, 1)')->execute([$year]);
    $settings = [
        'event' => ['name' => 'Bahrain National Day ' . $year, 'date' => $year . '-12-16', 'venue' => 'Kingdom University campus',
                    'email' => '', 'phone' => '', 'domains' => 'ku.edu.bh'],
        'ranks' => ['silver' => 1, 'gold' => 2, 'platinum' => 3, 'crystal' => 5],
    ];
    $set = $pdo->prepare('INSERT INTO settings (setting_key, value) VALUES (?, ?)');
    foreach ($settings as $key => $value) {
        $set->execute([$key, json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]);
    }
    $pdo->prepare("INSERT INTO staff (name, username, role, is_active, password_hash, password_changed_at) VALUES (?, ?, 'admin', 1, ?, NOW())")
        ->execute([$adminName, $username, $hash]);
    $adminId = (int) $pdo->lastInsertId();
    $pdo->prepare("INSERT INTO audit_log (actor_type, actor_name, action, target, detail) VALUES ('system', 'Installer', 'system.installed', ?, ?)")
        ->execute(['S-' . $adminId, json_encode(['event_year' => $year, 'admin' => $username])]);
    $pdo->commit();
} catch (PDOException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    fail('Saving the starting data failed: ' . $e->getMessage() . PHP_EOL
        . 'The tables exist but are empty: delete the database "' . $name . '" in phpMyAdmin and run this again.');
}

out();
out('Done. The database "' . $name . '" is ready:');
out('  - ' . $count . ' tables');
out('  - active event year ' . $year);
out('  - administrator "' . $username . '" (staff sign-in with this account works from Stage 2)');
