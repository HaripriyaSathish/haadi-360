<?php
/** Creates the database, tables, starting content and admin login. Safe to run again: existing data is kept, and fields added since the last run get their starting content. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/src/core.php';
if (!is_pg() && !is_file(__DIR__ . '/.env')) {
    file_put_contents(__DIR__ . '/.env', str_replace('APP_KEY=', 'APP_KEY=' . bin2hex(random_bytes(32)), file_get_contents(__DIR__ . '/.env.example')));
    exit("Created backend/.env. Put your MySQL password after DB_PASS= in that file, then run this command again.\n");
}
$name = 'PostgreSQL';
if (!is_pg()) {
    try {
        $pdo = new PDO('mysql:host=' . env('DB_HOST') . ';port=' . env('DB_PORT', '3306') . ';charset=utf8mb4', env('DB_USER'), env('DB_PASS'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    } catch (PDOException $e) {
        exit("Could not connect to MySQL. Check that MySQL is running and that DB_USER and DB_PASS in backend/.env are correct.\n" . $e->getMessage() . "\n");
    }
    $name = preg_replace('/\W/', '', env('DB_NAME', 'haadi360'));
    $pdo->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
}
db()->exec(file_get_contents(__DIR__ . '/database/' . (is_pg() ? 'schema.pgsql.sql' : 'schema.sql')));
/** Adds a row unless it exists. */
$add = fn(string $into, array $v) => q('INSERT ' . (is_pg() ? '' : 'IGNORE ') . "INTO $into VALUES (" . implode(',', array_fill(0, count($v), '?')) . ')' . (is_pg() ? ' ON CONFLICT DO NOTHING' : ''), $v)->rowCount();
$addMedia = function (string $f) use ($add): void {
    [$w, $h] = getimagesize($f) ?: [null, null]; // a PDF has no width and height
    $add('media (url, name, mime, size_bytes, width, height)', ['/uploads/' . basename($f), basename($f), mime_content_type($f), filesize($f), $w, $h]);
};

$n = 0;
$order = 0;
foreach (require __DIR__ . '/config/sections.php' as $slug => $p) {
    $add('pages (slug, title, path, meta_title, meta_description, sort_order)', [$slug, $p['title'], $p['path'], $p['meta_title'], $p['meta_description'], $order++]);
    $pid = q('SELECT id FROM pages WHERE slug = ?', [$slug])->fetchColumn();
    $i = 0;
    foreach ($p['sections'] as $key => $s) $n += $add('sections (page_id, section_key, content, sort_order)', [$pid, $key, json_encode($s['content'], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $i++]);
    foreach ($p['sections'] as $key => $s) {
        $old = json_decode(q('SELECT content FROM sections WHERE page_id = ? AND section_key = ?', [$pid, $key])->fetchColumn(), true);
        $new = $old + $s['content'];
        // a button saved before buttons could have a PDF gets its starting PDF once
        foreach ($s['content']['buttons'] ?? [] as $b) foreach ($new['buttons'] as $j => $row) {
            if (!isset($b['file']) || isset($row['file']) || $row['label'] !== $b['label']) continue;
            $new['buttons'][$j]['file'] = $b['file'];
            $addMedia(__DIR__ . '/public' . $b['file']);
        }
        if ($new != $old) q('UPDATE sections SET content = ? WHERE page_id = ? AND section_key = ?', [json_encode($new, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $pid, $key]);
    }
}
// on Render this runs at every start: images the client deleted must not come back
if (!is_pg() || !q('SELECT COUNT(*) FROM media')->fetchColumn()) foreach (glob(__DIR__ . '/public/uploads/*.{webp,png,jpg,gif,pdf}', GLOB_BRACE) as $f) $addMedia($f);
if (!q('SELECT COUNT(*) FROM admins')->fetchColumn()) q('INSERT INTO admins (username, password_hash) VALUES (?, ?)', ['admin', password_hash('admin123', PASSWORD_BCRYPT, ['cost' => 12])]);
echo "Database '$name' is ready. Sections added: $n.\n";
