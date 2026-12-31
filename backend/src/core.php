<?php
declare(strict_types=1);

const ROOT = __DIR__ . '/..';

class ApiError extends Exception
{
    public function __construct(public int $status, string $message, public array $errors = [])
    {
        parent::__construct($message);
    }
}

/** A value from backend/.env, or from the server's own settings (Render > Environment). */
function env(string $key, string $default = ''): string
{
    static $env = null;
    if ($env === null) {
        $env = [];
        foreach (@file(ROOT . '/.env', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) ?: [] as $line) {
            if ($line[0] === '#' || !str_contains($line, '=')) continue;
            [$k, $v] = explode('=', $line, 2);
            $env[trim($k)] = trim($v);
        }
    }
    if (isset($env[$key])) return $env[$key];
    $server = getenv($key);
    return $server === false ? $default : trim($server);
}

/** On this computer the website uses MySQL. On Render, DATABASE_URL points to PostgreSQL (Neon). */
function is_pg(): bool
{
    return env('DATABASE_URL') !== '';
}

const PDO_OPTIONS = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC];

function connect_mysql(): PDO
{
    return new PDO(
        sprintf('mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4', env('DB_HOST', '127.0.0.1'), env('DB_PORT', '3306'), env('DB_NAME', 'haadi360')),
        env('DB_USER', 'root'),
        env('DB_PASS'),
        PDO_OPTIONS + [PDO::ATTR_EMULATE_PREPARES => false]
    );
}

function connect_pg(string $url): PDO
{
    $u = parse_url($url);
    if (!isset($u['host'], $u['user'], $u['path'])) throw new RuntimeException('DATABASE_URL is not a PostgreSQL address.');
    $dsn = "pgsql:host={$u['host']};port=" . ($u['port'] ?? 5432) . ';dbname=' . rawurldecode(trim($u['path'], '/')) . ';sslmode=require';
    // older PostgreSQL libraries (XAMPP) need the Neon endpoint name. It must match the host name exactly, or newer ones (Render) are refused
    if (str_ends_with($u['host'], '.neon.tech')) $dsn .= ";options='endpoint=" . explode('.', $u['host'])[0] . "'";
    // Neon's connection pooler can give each query another connection, so nothing may depend on the previous query
    return new PDO($dsn, rawurldecode($u['user']), rawurldecode($u['pass'] ?? ''), PDO_OPTIONS + [PDO::PGSQL_ATTR_DISABLE_PREPARES => true]);
}

function db(): PDO
{
    static $pdo = null;
    return $pdo ??= is_pg() ? connect_pg(env('DATABASE_URL')) : connect_mysql();
}

/** The current time in SQL, or the time a while ago, such as sql_time('15 MINUTE'). */
function sql_time(string $ago = ''): string
{
    if (is_pg()) return "(NOW() AT TIME ZONE 'Asia/Kolkata')" . ($ago ? " - INTERVAL '$ago'" : '');
    return 'NOW()' . ($ago ? " - INTERVAL $ago" : '');
}

/** Runs an INSERT and returns the new row's id. */
function insert_id(string $sql, array $params): int
{
    if (is_pg()) return (int) q("$sql RETURNING id", $params)->fetchColumn();
    q($sql, $params);
    return (int) db()->lastInsertId();
}

/* ---------- uploaded files: on disk, and on Render also in the database because its disk is emptied on every deploy ---------- */
function keep_file(string $path): void
{
    if (is_pg()) q("INSERT INTO files (path, data) VALUES (?, decode(?, 'base64')) ON CONFLICT (path) DO UPDATE SET data = EXCLUDED.data", [$path, base64_encode(file_get_contents(ROOT . $path))]);
}

/** Puts a file back on the disk from the database if it is missing. Returns false when it does not exist anywhere. */
function restore_file(string $path): bool
{
    if (is_file(ROOT . $path)) return true;
    if (!is_pg()) return false;
    $data = q("SELECT encode(data, 'base64') FROM files WHERE path = ?", [$path])->fetchColumn();
    if ($data === false) return false;
    $tmp = ROOT . $path . '.' . bin2hex(random_bytes(4));
    file_put_contents($tmp, base64_decode($data));
    return rename($tmp, ROOT . $path);
}

function forget_file(string $path): void
{
    @unlink(ROOT . $path);
    if (is_pg()) q('DELETE FROM files WHERE path = ?', [$path]);
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    $st->execute($params);
    return $st;
}

function json_out(mixed $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    if (!headers_sent()) header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function body(): array
{
    $raw = file_get_contents('php://input', false, null, 0, 2_000_000);
    $data = json_decode($raw ?: '[]', true);
    if (!is_array($data)) throw new ApiError(400, 'The request could not be read.');
    return $data;
}

function client_ip(): string
{
    // Render's proxy sits in front of the website and passes the visitor's address in this header
    $proxy = env('RENDER') !== '' ? ($_SERVER['HTTP_CF_CONNECTING_IP'] ?? trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '')[0])) : '';
    return filter_var($proxy, FILTER_VALIDATE_IP) ?: ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
}

function setting(string $key, array $default = []): array
{
    $v = q('SELECT setting_value FROM settings WHERE setting_key = ?', [$key])->fetchColumn();
    return $v === false ? $default : (json_decode($v, true) ?: []) + $default;
}

function save_setting(string $key, array $value): void
{
    q('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ' . (is_pg() ? 'ON CONFLICT (setting_key) DO UPDATE SET setting_value = EXCLUDED.setting_value' : 'ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)'), [$key, json_encode($value, JSON_UNESCAPED_UNICODE)]);
}

/* ---------- encryption for secrets stored in the database ---------- */
function app_key(): string
{
    $key = env('APP_KEY');
    if (!preg_match('/^[0-9a-f]{64}$/i', $key) && strlen($key) >= 32) return hash('sha256', $key, true); // the key Render creates
    if (!preg_match('/^[0-9a-f]{64}$/i', $key)) throw new RuntimeException('APP_KEY is missing. Run: php setup.php');
    return hex2bin($key);
}

function encrypt_secret(string $plain): string
{
    $iv = random_bytes(12);
    $ct = openssl_encrypt($plain, 'aes-256-gcm', app_key(), OPENSSL_RAW_DATA, $iv, $tag);
    return base64_encode($iv . $tag . $ct);
}

function decrypt_secret(?string $data): string
{
    if (!$data) return '';
    $raw = base64_decode($data);
    $plain = openssl_decrypt(substr($raw, 28), 'aes-256-gcm', app_key(), OPENSSL_RAW_DATA, substr($raw, 0, 12), substr($raw, 12, 16));
    return $plain === false ? '' : $plain;
}

/* ---------- rate limits ---------- */
function too_many(string $bucket, int $limit, int $minutes, string $message): void
{
    $n = (int) q("SELECT COUNT(*) FROM rate_limits WHERE bucket = ? AND ip = ? AND created_at > " . sql_time("$minutes MINUTE"), [$bucket, client_ip()])->fetchColumn();
    if ($n >= $limit) {
        header('Retry-After: ' . $minutes * 60);
        throw new ApiError(429, $message);
    }
}

function hit(string $bucket): void
{
    q('INSERT INTO rate_limits (bucket, ip) VALUES (?, ?)', [$bucket, client_ip()]);
    if (random_int(1, 50) === 1) q('DELETE FROM rate_limits WHERE created_at < ' . sql_time('1 DAY'));
}

function log_activity(string $action, ?int $adminId = null): void
{
    q('INSERT INTO activity_log (admin_id, action, ip) VALUES (?, ?, ?)', [$adminId, mb_substr($action, 0, 190), client_ip()]);
}

/* ---------- security headers ---------- */
function security_headers(string $path): array
{
    $admin = (bool) preg_match('#^/(admin|api/admin|api/auth)(/|$)#', $path);
    $csp = [
        "default-src 'self'", "script-src 'self'", "connect-src 'self'", "img-src 'self' data: blob:",
        "style-src 'self' 'unsafe-inline'", "font-src 'self'", 'frame-src ' . ($admin ? "'none'" : 'https://www.google.com https://maps.google.com'),
        "object-src 'none'", "base-uri 'self'", "form-action 'self'", 'frame-ancestors ' . ($admin ? "'none'" : "'self'"),
    ];
    if (is_https()) $csp[] = 'upgrade-insecure-requests';
    $h = [
        'Content-Security-Policy' => implode('; ', $csp),
        'Strict-Transport-Security' => 'max-age=31536000; includeSubDomains',
        'X-Content-Type-Options' => 'nosniff',
        'X-Frame-Options' => $admin ? 'DENY' : 'SAMEORIGIN',
        'Referrer-Policy' => 'strict-origin-when-cross-origin',
        'Permissions-Policy' => 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
        'Cross-Origin-Opener-Policy' => 'same-origin',
        'Cross-Origin-Resource-Policy' => str_starts_with($path, '/uploads/') ? 'cross-origin' : 'same-site',
    ];
    if ($admin) $h += ['X-Robots-Tag' => 'noindex, nofollow', 'Cache-Control' => 'no-store'];
    return $h;
}
