<?php
declare(strict_types=1);

function schema(): array
{
    static $s = null;
    return $s ??= require ROOT . '/config/sections.php';
}

/** Saved content of a section; anything the client has not saved yet comes from the starting content. */
function section_content(string $slug, string $key, ?string $json): array
{
    return (json_decode($json ?: '[]', true) ?: []) + (schema()[$slug]['sections'][$key]['content'] ?? []);
}

/** A section of the header, footer and site text, for use in PHP. */
function site_text(string $section): array
{
    static $all = [];
    return $all[$section] ??= section_content('global', $section, q("SELECT s.content FROM sections s JOIN pages p ON p.id = s.page_id WHERE p.slug = 'global' AND s.section_key = ?", [$section])->fetchColumn() ?: null);
}
/** A form message; {number} becomes the limit. */
function form_text(string $key, int $number = 0): string { return str_replace('{number}', (string) $number, site_text('forms')[$key]); }

/** Everything the public website needs: visible sections, and the ones that are always needed. */
function site_data(): array
{
    $pages = [];
    foreach (q('SELECT * FROM pages ORDER BY sort_order') as $p) {
        $pages[$p['id']] = ['slug' => $p['slug'], 'title' => $p['title'], 'path' => $p['path'], 'meta_title' => $p['meta_title'], 'meta_description' => $p['meta_description'], 'updated' => substr($p['updated_at'], 0, 10), 'sections' => []];
    }
    foreach (schema()['global']['sections'] as $key => $def) if (!empty($def['always'])) foreach ($pages as $id => $p) if ($p['slug'] === 'global') $pages[$id]['sections'][$key] = site_text($key);
    foreach (q('SELECT * FROM sections WHERE is_visible = 1 ORDER BY sort_order') as $s) {
        $pages[$s['page_id']]['sections'][$s['section_key']] = section_content($pages[$s['page_id']]['slug'], $s['section_key'], $s['content']);
        $pages[$s['page_id']]['updated'] = max($pages[$s['page_id']]['updated'], substr($s['updated_at'], 0, 10));
    }
    $out = [];
    foreach ($pages as $p) $out[$p['slug']] = $p;
    return $out;
}

function site_url(string $host = ''): string
{
    $set = setting('site', ['url' => ''])['url'];
    if ($set !== '') return rtrim($set, '/');
    $host = $host ?: ($_SERVER['HTTP_HOST'] ?? 'localhost');
    if (!preg_match('/^[a-z0-9.-]+(:\d+)?$/i', $host)) $host = 'localhost';
    return (is_https() ? 'https' : 'http') . '://' . $host;
}

function e(mixed $s): string { return htmlspecialchars((string) $s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

/** Plain semantic HTML of a section, so crawlers without JavaScript can read all of it. */
function section_html(array $fields, array $c, bool $isFirst): string
{
    $h = '';
    foreach ($fields as $f) {
        $k = $f['key'];
        $v = $c[$k] ?? '';
        if (!empty($f['quiet']) || $v === '' || $v === [] || in_array($f['type'], ['url', 'icon', 'bool', 'pdf'], true) || str_ends_with($k, '_alt') || str_ends_with($k, 'success_message') || $k === 'highlight') continue;
        if ($f['type'] === 'image') {
            $h .= '<img src="' . e($v) . '" alt="' . e($c[$k . '_alt'] ?? $c['image_alt'] ?? $c['name'] ?? '') . '" loading="lazy">';
        } elseif ($f['type'] === 'strings') {
            $h .= '<ul>' . implode('', array_map(fn($x) => '<li>' . e($x) . '</li>', $v)) . '</ul>';
        } elseif ($f['type'] === 'list') {
            $h .= '<ul>';
            foreach ($v as $row) $h .= '<li>' . (isset($row['label'], $row['url']) && $row['url'] !== '' ? '<a href="' . e(($row['file'] ?? '') ?: $row['url']) . '">' . e($row['value'] ?? $row['label']) . '</a>' : section_html($f['fields'], $row, false)) . '</li>';
            $h .= '</ul>';
        } elseif (($k === 'title' || $k === 'heading' || $k === 'name') && isset($c[$k])) {
            $tag = $isFirst ? 'h1' : (isset($f['_sub']) ? 'h3' : 'h2');
            $h .= "<$tag>" . e(str_replace("\n", ' ', $v) . (!empty($c['highlight']) ? ' ' . $c['highlight'] : '')) . "</$tag>";
        } elseif (str_ends_with($k, '_label') || preg_match('/^button\d/', $k)) {
            $url = $c[str_replace('_label', '_url', $k)] ?? '';
            if ($url !== '') $h .= '<p><a href="' . e($url) . '">' . e($v) . '</a></p>';
        } else {
            foreach (preg_split('/\n\s*\n/', $v) as $p) $h .= '<p>' . nl2br(e($p), false) . '</p>';
        }
    }
    return $h;
}

/** Other spellings of a page's address (old names, capitals, a slash at the end). Returns the right address, or null. */
function redirect_target(string $path): ?string
{
    $p = '/' . strtolower(trim($path, '/'));
    $p = ['/home' => '/', '/index' => '/', '/index.php' => '/', '/index.html' => '/', '/about-us' => '/about', '/our-services' => '/services', '/service' => '/services', '/career' => '/careers', '/careers-opportunities' => '/careers', '/careers-and-opportunities' => '/careers', '/contact-us' => '/contact', '/privacy' => '/privacy-policy', '/terms' => '/terms-and-conditions'][$p] ?? $p;
    if ($p === $path) return null;
    return q('SELECT path FROM pages WHERE path = ?', [$p])->fetchColumn() ?: null;
}

/** Returns status, <head> tags and body HTML for a public URL. */
function render_page(string $path, string $host = ''): array
{
    $path = '/' . trim($path, '/');
    $text = site_text('site');
    $icons = '<link rel="icon" href="' . e($text['favicon']) . '"><link rel="apple-touch-icon" href="' . e($text['touch_icon']) . '">';
    if (preg_match('#^/admin(/[\w/-]*)?$#', $path)) {
        $hd = site_text('header');
        $brand = ['logo' => $hd['logo'], 'name' => $hd['brand_name'], 'accent' => $hd['brand_accent'], 'compass_text' => $text['compass_text']];
        return ['status' => 200, 'head' => '<title>Admin | ' . e(trim("{$brand['name']} {$brand['accent']}")) . '</title><meta name="robots" content="noindex, nofollow">' . $icons, 'body' => '',
            'data' => '<script type="application/json" id="admin-data">' . json_encode($brand, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) . '</script>'];
    }
    $site = site_data();
    $json = '<script type="application/json" id="site-data">' . json_encode($site, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP) . '</script>';
    $page = null;
    foreach ($site as $p) if ($p['path'] === $path) $page = $p;
    if (!$page) {
        $nf = site_text('notfound');
        return ['status' => 404, 'head' => '<title>' . e($nf['meta_title']) . '</title><meta name="robots" content="noindex">' . $icons, 'body' => '<div class="prerender"><main><h1>' . e($nf['title']) . '</h1><p>' . e($nf['text']) . '</p><p><a href="' . e($nf['button_url']) . '">' . e($nf['button_label']) . '</a></p></main></div>', 'data' => $json];
    }
    $base = site_url($host);
    $url = $base . ($path === '/' ? '/' : $path);
    $hero = $page['sections']['hero'] ?? [];
    $heroImage = $hero['image'] ?? $hero['slides'][0]['image'] ?? '';
    $image = $base . ($heroImage ?: $text['share_image']);
    $contact = $site['contact']['sections']['info']['items'] ?? [];
    $find = fn(string $icon) => array_values(array_filter($contact, fn($i) => $i['icon'] === $icon))[0]['value'] ?? '';
    $socials = array_values(array_filter(array_column($site['global']['sections']['footer']['socials'] ?? [], 'url')));
    $graph = [
        array_filter(['@type' => 'ProfessionalService', '@id' => "$base/#organization", 'name' => $text['company'], 'url' => "$base/", 'logo' => $base . site_text('header')['logo'], 'image' => $base . $text['share_image'],
            'description' => $site['home']['meta_description'], 'email' => $find('mail'), 'telephone' => $find('phone'), 'address' => $find('location'), 'sameAs' => $socials]),
        ['@type' => 'WebSite', '@id' => "$base/#website", 'name' => $text['company'], 'url' => "$base/", 'publisher' => ['@id' => "$base/#organization"]],
        ['@type' => 'WebPage', 'name' => $page['meta_title'], 'description' => $page['meta_description'], 'url' => $url, 'dateModified' => $page['updated'], 'isPartOf' => ['@id' => "$base/#website"]],
    ];
    if ($page['slug'] === 'services') foreach (['education', 'learning', 'talent', 'business'] as $k) if ($s = $page['sections'][$k] ?? null) $graph[] = ['@type' => 'Service', 'name' => $s['title'], 'description' => $s['text'], 'url' => "$url#$k", 'provider' => ['@id' => "$base/#organization"]];

    $t = e($page['meta_title']);
    $d = e($page['meta_description']);
    $head = $icons . "<title>$t</title><meta name=\"description\" content=\"$d\"><link rel=\"canonical\" href=\"" . e($url) . '">'
        . "<meta property=\"og:type\" content=\"website\"><meta property=\"og:site_name\" content=\"" . e($text['company']) . "\"><meta property=\"og:title\" content=\"$t\"><meta property=\"og:description\" content=\"$d\"><meta property=\"og:url\" content=\"" . e($url) . '"><meta property="og:image" content="' . e($image) . '"><meta name="twitter:card" content="summary_large_image">'
        . '<script type="application/ld+json">' . json_encode(['@context' => 'https://schema.org', '@graph' => $graph], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) . '</script>';
    if ($heroImage !== '') $head .= '<link rel="preload" as="image" href="' . e($heroImage) . '">';

    $schema = schema();
    $body = '';
    if ($hd = $site['global']['sections']['header'] ?? null) $body .= '<header><nav>' . implode(' ', array_map(fn($l) => '<a href="' . e($l['url']) . '">' . e($l['label']) . '</a>', $hd['links'])) . '</nav></header>';
    $body .= '<main>';
    $first = true;
    foreach ($page['sections'] as $key => $c) {
        $def = $schema[$page['slug']]['sections'][$key] ?? null;
        if (!$def) continue;
        $body .= '<section>' . section_html($def['fields'], $c, $first) . '</section>';
        $first = false;
    }
    $body .= '</main>';
    if ($ft = $site['global']['sections']['footer'] ?? null) $body .= '<footer>' . section_html($schema['global']['sections']['footer']['fields'], $ft, false) . '</footer>';
    return ['status' => 200, 'head' => $head, 'body' => "<div class=\"prerender\">$body</div>", 'data' => $json];
}

function text_file(string $path): ?array
{
    // backend/public/robots.txt and sitemap.xml are used as they are; without them the website writes its own
    $types = ['/robots.txt' => 'text/plain', '/sitemap.xml' => 'application/xml'];
    if (isset($types[$path]) && is_file(ROOT . "/public$path")) return [$types[$path], file_get_contents(ROOT . "/public$path")];
    $base = site_url();
    if ($path === '/robots.txt') {
        $bots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot-Extended', 'CCBot', '*'];
        return ['text/plain', implode("\n", array_map(fn($b) => "User-agent: $b", $bots)) . "\nAllow: /\nDisallow: /admin\nDisallow: /api/\n\nSitemap: $base/sitemap.xml\n"];
    }
    if ($path === '/.well-known/security.txt') {
        $mail = array_values(array_filter(section_content('contact', 'info', q("SELECT s.content FROM sections s JOIN pages p ON p.id = s.page_id WHERE p.slug = 'contact' AND s.section_key = 'info'")->fetchColumn() ?: null)['items'], fn($i) => $i['icon'] === 'mail'))[0]['value'] ?? '';
        return ['text/plain', "Contact: mailto:$mail\nExpires: " . gmdate('Y-m-d\T00:00:00\Z', strtotime('+11 months')) . "\nPreferred-Languages: en, ta\nCanonical: $base/.well-known/security.txt\n"];
    }
    if ($path === '/sitemap.xml') {
        $x = '<?xml version="1.0" encoding="UTF-8"?>' . "\n<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
        foreach (site_data() as $p) if ($p['path']) $x .= '  <url><loc>' . e($base . $p['path']) . "</loc><lastmod>{$p['updated']}</lastmod></url>\n";
        return ['application/xml', $x . "</urlset>\n"];
    }
    if ($path === '/llms.txt') {
        $site = site_data();
        $t = "# " . site_text('site')['company'] . "\n\n> {$site['home']['meta_description']}\n\n## Pages\n\n";
        foreach ($site as $p) if ($p['path']) $t .= "- [{$p['title']}]($base{$p['path']}): {$p['meta_description']}\n";
        $t .= "\n## Services\n\n";
        foreach (['education', 'learning', 'talent', 'business'] as $k) if ($s = $site['services']['sections'][$k] ?? null) $t .= "### {$s['title']}\n\n{$s['text']}\n\n" . implode('', array_map(fn($x) => "- $x\n", $s['points'])) . "\n";
        if ($i = $site['contact']['sections']['info'] ?? null) $t .= "## Contact\n\n" . implode('', array_map(fn($x) => "- {$x['label']}: {$x['value']}\n", $i['items']));
        return ['text/plain', $t];
    }
    return null;
}
