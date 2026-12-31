<?php
/**
 * Copies this computer's MySQL data and uploaded files to PostgreSQL (Neon) for the website on Render.
 * Set NEON_DATABASE_URL in the terminal first (see README). MySQL is only read, never changed.
 *   php backend/tools/copy-to-neon.php            first copy: every table; stops if Neon already has data
 *   php backend/tools/copy-to-neon.php --content  later: replaces only the page content and images on Neon.
 *                                                 The admin login, form entries and email settings there are kept.
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../src/core.php';
$url = (string) getenv('NEON_DATABASE_URL');
if ($url === '') exit("Set NEON_DATABASE_URL first. See README.md, \"Put the website on Render\".\n");
if (!extension_loaded('pdo_pgsql')) exit("PostgreSQL support is off in PHP. Run: php -d extension=pdo_pgsql backend/tools/copy-to-neon.php\n");
$contentOnly = in_array('--content', $argv, true);
$from = connect_mysql();
try {
    $to = connect_pg($url);
} catch (PDOException $e) {
    exit("Could not connect to Neon. Check the address in NEON_DATABASE_URL.\n");
}
$to->exec(file_get_contents(__DIR__ . '/../database/schema.pgsql.sql'));
$content = ['pages', 'sections', 'media'];
$tables = $contentOnly ? $content : ['admins', ...$content, 'settings', 'enquiries', 'applications', 'rate_limits', 'activity_log'];

$to->beginTransaction(); // everything is copied, or nothing
try {
    if ($contentOnly) $to->exec('DELETE FROM sections; DELETE FROM pages; DELETE FROM media');
    else foreach ($tables as $t) if ($to->query("SELECT 1 FROM $t LIMIT 1")->fetchColumn()) throw new RuntimeException("Neon already has data in \"$t\". Nothing was changed. To update only the page content and images, add --content.");
    foreach ($tables as $t) {
        $n = 0;
        foreach ($from->query("SELECT * FROM $t")->fetchAll() as $row) {
            if ($t === 'settings' && $row['setting_key'] === 'smtp') continue; // SMTP is only for this computer
            $to->prepare("INSERT INTO $t (" . implode(',', array_keys($row)) . ') VALUES (' . implode(',', array_fill(0, count($row), '?')) . ')')->execute(array_values($row));
            $n++;
        }
        if ($t !== 'settings') $to->query("SELECT setval(pg_get_serial_sequence('$t', 'id'), COALESCE((SELECT MAX(id) FROM $t), 0) + 1, false)");
        echo str_pad($t, 14), "$n rows\n";
    }
    $files = array_map(fn($u) => "/public$u", $from->query('SELECT url FROM media')->fetchAll(PDO::FETCH_COLUMN));
    if (!$contentOnly) foreach ($from->query('SELECT resume_file FROM applications WHERE resume_file IS NOT NULL')->fetchAll(PDO::FETCH_COLUMN) as $r) $files[] = "/storage/resumes/$r";
    $n = 0;
    foreach ($files as $f) {
        if (!is_file(ROOT . $f)) { echo "Missing on this computer, skipped: $f\n"; continue; }
        $to->prepare("INSERT INTO files (path, data) VALUES (?, decode(?, 'base64')) ON CONFLICT (path) DO UPDATE SET data = EXCLUDED.data")->execute([$f, base64_encode(file_get_contents(ROOT . $f))]);
        $n++;
    }
    echo str_pad('files', 14), "$n copied\n";
    $to->commit();
    echo "Done.\n";
} catch (Throwable $e) {
    $to->rollBack();
    exit($e->getMessage() . "\n");
}
