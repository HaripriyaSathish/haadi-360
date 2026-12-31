<?php
declare(strict_types=1);
/** Front controller: API, uploads, crawler files and (after `npm run build`) the website itself. */
ini_set('display_errors', '0');
ini_set('log_errors', '1');
error_reporting(E_ALL);
header_remove('X-Powered-By');
date_default_timezone_set('Asia/Kolkata');

foreach (['core', 'validate', 'mailer', 'auth', 'site', 'public_api', 'admin_api'] as $f) require __DIR__ . "/../src/$f.php";

$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
$method = $_SERVER['REQUEST_METHOD'] === 'HEAD' ? 'GET' : $_SERVER['REQUEST_METHOD'];
foreach (security_headers($path) as $k => $v) header("$k: $v");

try {
    if (str_starts_with($path, '/api/')) {
        $seg = array_slice(explode('/', trim($path, '/')), 1);
        if ($seg[0] === 'auth') handle_auth($seg[1] ?? '', $method);
        if ($seg[0] === 'admin') handle_admin(array_slice($seg, 1), $method);
        if ($path === '/api/render' && $method === 'GET') { // used by the Vite dev server
            $host = is_string($_GET['host'] ?? null) ? $_GET['host'] : '';
            $page = is_string($_GET['path'] ?? null) ? $_GET['path'] : '/';
            json_out(render_page($page, $host) + ['headers' => security_headers($page)]);
        }
        if ($path === '/api/site' && $method === 'GET') json_out(site_data());
        if ($path === '/api/enquiry' && $method === 'POST') handle_enquiry();
        if ($path === '/api/application' && $method === 'POST') handle_application();
        throw new ApiError(in_array($path, ['/api/site', '/api/enquiry', '/api/application'], true) ? 405 : 404, 'Not found.');
    }

    // Static files (reached with PHP's built-in server, or when an uploaded image has to come back from the database)
    if (preg_match('#^/(uploads|assets)/[\w-][\w.-]*$|^/[\w-]+\.png$#', $path) && (is_file(__DIR__ . $path) || (str_starts_with($path, '/uploads/') && restore_file("/public$path")))) {
        $types = ['webp' => 'image/webp', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'gif' => 'image/gif', 'pdf' => 'application/pdf', 'js' => 'text/javascript', 'css' => 'text/css', 'woff2' => 'font/woff2', 'svg' => 'image/svg+xml'];
        header('Content-Type: ' . ($types[pathinfo($path, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
        header('Cache-Control: public, max-age=' . (str_starts_with($path, '/assets/') ? '31536000, immutable' : '86400'));
        header('Content-Length: ' . filesize(__DIR__ . $path));
        readfile(__DIR__ . $path);
        exit;
    }
    if ($t = text_file($path)) {
        header("Content-Type: $t[0]; charset=utf-8");
        echo $t[1];
        exit;
    }

    if ($method === 'GET' && ($to = redirect_target($path))) {
        $query = (string) parse_url($_SERVER['REQUEST_URI'], PHP_URL_QUERY);
        header('Location: ' . $to . ($query !== '' ? "?$query" : ''), true, 301);
        exit;
    }

    $template = @file_get_contents(__DIR__ . '/app.html') ?: '<!doctype html><html lang="en"><head><meta charset="utf-8"><!--app-head--></head><body><div id="root"><!--app-body--></div><!--app-data--></body></html>';
    $r = render_page($path);
    http_response_code($r['status']);
    header('Content-Type: text/html; charset=utf-8');
    if (!str_starts_with($path, '/admin')) header('Cache-Control: no-cache');
    echo strtr($template, ['<!--app-head-->' => $r['head'], '<!--app-body-->' => $r['body'], '<!--app-data-->' => $r['data'] ?? '']);
} catch (ApiError $e) {
    json_out(['message' => $e->getMessage()] + ($e->errors ? ['errors' => $e->errors] : []), $e->status);
} catch (Throwable $e) {
    error_log((string) $e);
    json_out(['message' => 'Something went wrong on our side. Please try again.'], 500);
}
