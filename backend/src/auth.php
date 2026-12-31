<?php
declare(strict_types=1);

const IDLE_SECONDS = 7200;
const MAX_SECONDS = 28800;

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_name('haadi_admin');
    session_save_path(realpath(ROOT . '/storage/sessions'));
    session_set_cookie_params(['lifetime' => 0, 'path' => '/api', 'secure' => is_https(), 'httponly' => true, 'samesite' => 'Strict']);
    ini_set('session.use_strict_mode', '1');
    ini_set('session.gc_maxlifetime', (string) MAX_SECONDS);
    session_cache_limiter('');
    session_start();
    $now = time();
    if (isset($_SESSION['started']) && ($now - $_SESSION['started'] > MAX_SECONDS || $now - $_SESSION['seen'] > IDLE_SECONDS)) $_SESSION = [];
    $_SESSION['started'] ??= $now;
    $_SESSION['seen'] = $now;
    $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
}

/** State-changing admin requests must come from this website and carry the session's token. */
function guard_write(): void
{
    if ($_SERVER['REQUEST_METHOD'] === 'GET') return;
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '' && strcasecmp((string) preg_replace('#^https?://#', '', $origin), $_SERVER['HTTP_HOST'] ?? '') !== 0) throw new ApiError(403, 'This request came from another website.');
    if (!hash_equals($_SESSION['csrf'], $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) throw new ApiError(419, 'Your session expired. Refresh the page and try again.');
}

function admin_row(int $id): array
{
    return q('SELECT * FROM admins WHERE id = ?', [$id])->fetch() ?: throw new ApiError(401, 'Please sign in.');
}

function require_admin(): array
{
    start_session();
    if (empty($_SESSION['admin_id'])) throw new ApiError(401, 'Please sign in.');
    $a = admin_row($_SESSION['admin_id']);
    if ((int) $a['session_version'] !== ($_SESSION['version'] ?? 0)) { $_SESSION = []; throw new ApiError(401, 'Please sign in again.'); }
    guard_write();
    return $a;
}

function auth_state(): array
{
    $s = ['csrf' => $_SESSION['csrf'], 'stage' => 'login'];
    if (!empty($_SESSION['admin_id'])) {
        $a = admin_row($_SESSION['admin_id']);
        if ((int) $a['session_version'] === ($_SESSION['version'] ?? 0)) return ['stage' => 'ready', 'username' => $a['username'], 'two_step' => (bool) $a['totp_enabled']] + $s;
        $_SESSION = ['csrf' => $s['csrf'], 'started' => time(), 'seen' => time()];
        return $s;
    }
    if (!empty($_SESSION['pending_id'])) {
        $a = admin_row($_SESSION['pending_id']);
        if ($a['totp_enabled']) return ['stage' => 'code'] + $s;
        unset($_SESSION['pending_id']);
    }
    return $s;
}

function complete_login(array $a): void
{
    session_regenerate_id(true);
    unset($_SESSION['pending_id'], $_SESSION['new_secret']);
    $_SESSION['admin_id'] = (int) $a['id'];
    $_SESSION['version'] = (int) $a['session_version'];
    $_SESSION['started'] = time();
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    q('UPDATE admins SET last_login_at = ' . sql_time() . ' WHERE id = ?', [$a['id']]);
    log_activity('Signed in', (int) $a['id']);
}

/* ---------- TOTP (RFC 6238), works with Google / Microsoft Authenticator, Authy ---------- */
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function base32_encode(string $bin): string
{
    $bits = '';
    foreach (str_split($bin) as $c) $bits .= str_pad(decbin(ord($c)), 8, '0', STR_PAD_LEFT);
    return implode('', array_map(fn($b) => B32[bindec(str_pad($b, 5, '0'))], str_split($bits, 5)));
}
function base32_decode_str(string $s): string
{
    $bits = '';
    foreach (str_split($s) as $c) $bits .= str_pad(decbin(strpos(B32, $c)), 5, '0', STR_PAD_LEFT);
    return implode('', array_map(fn($b) => chr(bindec($b)), array_filter(str_split($bits, 8), fn($b) => strlen($b) === 8)));
}
function totp_code(string $secret, int $step): string
{
    $h = hash_hmac('sha1', pack('J', $step), base32_decode_str($secret), true);
    $o = ord($h[19]) & 15;
    return str_pad((string) ((unpack('N', substr($h, $o, 4))[1] & 0x7fffffff) % 1000000), 6, '0', STR_PAD_LEFT);
}
/** Returns the matched time step, or 0. Steps already used are refused. */
function totp_match(string $secret, string $code, int $lastStep = 0): int
{
    $now = intdiv(time(), 30);
    foreach ([$now, $now - 1, $now + 1] as $step) if ($step > $lastStep && hash_equals(totp_code($secret, $step), $code)) return $step;
    return 0;
}
function totp_uri(string $user, string $secret): string
{
    return 'otpauth://totp/' . rawurlencode("Haadi 360 Admin:$user") . "?secret=$secret&issuer=" . rawurlencode('Haadi 360 Admin') . '&digits=6&period=30';
}
function new_recovery_codes(int $adminId): array
{
    $codes = array_map(fn() => strtoupper(bin2hex(random_bytes(2)) . '-' . bin2hex(random_bytes(2)) . '-' . bin2hex(random_bytes(2))), range(1, 8));
    q('UPDATE admins SET recovery_codes = ? WHERE id = ?', [json_encode(array_map(fn($c) => hash_hmac('sha256', $c, app_key()), $codes)), $adminId]);
    return $codes;
}
/** Accepts the 6-digit app code or a recovery code (each works once). */
function check_second_factor(array $a, string $code): bool
{
    if (preg_match('/^\d{6}$/', $code)) {
        $step = totp_match(decrypt_secret($a['totp_secret']), $code, (int) $a['totp_last_step']);
        return $step && q('UPDATE admins SET totp_last_step = ? WHERE id = ? AND totp_last_step < ?', [$step, $a['id'], $step])->rowCount() === 1;
    }
    $hashes = json_decode($a['recovery_codes'] ?? '[]', true) ?: [];
    $i = array_search(hash_hmac('sha256', strtoupper($code), app_key()), $hashes, true);
    if ($i === false) return false;
    unset($hashes[$i]);
    q('UPDATE admins SET recovery_codes = ? WHERE id = ?', [json_encode(array_values($hashes)), $a['id']]);
    log_activity('Used a recovery code', (int) $a['id']);
    return true;
}
