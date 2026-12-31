<?php
declare(strict_types=1);

function handle_auth(string $action, string $method): never
{
    start_session();
    if ($method === 'GET' && $action === 'me') json_out(auth_state());
    if ($method !== 'POST') throw new ApiError(405, 'Method not allowed.');
    guard_write();
    $b = body();
    $slow = 'Too many attempts. Try again in 15 minutes.';

    if ($action === 'login') {
        too_many('login', 5, 15, $slow);
        $user = clean($b['username'] ?? '');
        $pass = is_string($b['password'] ?? null) ? $b['password'] : '';
        check(['username' => $user === '' ? 'Enter your username.' : null, 'password' => $pass === '' ? 'Enter your password.' : null]);
        $a = q('SELECT * FROM admins WHERE LOWER(username) = LOWER(?)', [$user])->fetch();
        $ok = password_verify($pass, $a['password_hash'] ?? '$2y$12$C6UzMDM.H6dfI/f/IKcEeO5ZQ0m8Q0m8Q0m8Q0m8Q0m8Q0m8Q0m8Q');
        if (!$a || !$ok) { hit('login'); throw new ApiError(401, 'The username or password is incorrect.'); }
        session_regenerate_id(true);
        unset($_SESSION['admin_id']);
        if ($a['totp_enabled']) $_SESSION['pending_id'] = (int) $a['id'];
        else complete_login($a); // two-step verification is optional, turned on in Account & security
        json_out(auth_state());
    }
    if ($action === 'verify') {
        if (empty($_SESSION['pending_id'])) throw new ApiError(401, 'Please sign in with your password first.');
        too_many('code', 5, 15, $slow);
        $a = admin_row($_SESSION['pending_id']);
        $code = str_replace(' ', '', clean($b['code'] ?? ''));
        check(['code' => $code === '' ? 'Enter the security code.' : null]);
        if (!$a['totp_enabled'] || !check_second_factor($a, $code)) { hit('code'); throw new ApiError(422, 'That code is not correct.', ['code' => 'That code is not correct or was already used. Wait for the next code and try again.']); }
        complete_login($a);
        json_out(auth_state());
    }
    if ($action === 'logout') {
        $_SESSION = [];
        session_regenerate_id(true);
        json_out(['ok' => true]);
    }
    throw new ApiError(404, 'Not found.');
}

function save_media(array $file): array
{
    if (in_array($file['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || $file['size'] > 5 * 1024 * 1024) throw new ApiError(422, 'The file must be 5 MB or smaller.');
    if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) throw new ApiError(422, 'The file could not be uploaded. Try again.');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
    $pdf = $mime === 'application/pdf';
    $ext = $pdf ? 'pdf' : ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'image/gif' => 'gif'][$mime] ?? null;
    $size = $pdf ? [null, null] : ($ext ? @getimagesize($file['tmp_name']) : false);
    if (!$size) throw new ApiError(422, 'Upload a JPG, PNG, WebP or GIF image, or a PDF.');
    if ($size[0] > 6000 || $size[1] > 6000) throw new ApiError(422, 'The image must be at most 6000 pixels wide and tall.');
    // visitors see the name of a PDF when it downloads, so it keeps its own name
    $own = $pdf ? trim(mb_substr(preg_replace('/[^A-Za-z0-9]+/', '-', pathinfo((string) $file['name'], PATHINFO_FILENAME)), 0, 80), '-') : '';
    $url = '/uploads/' . ($own !== '' ? $own . '-' . bin2hex(random_bytes(3)) : bin2hex(random_bytes(12))) . ".$ext";
    if (!move_uploaded_file($file['tmp_name'], ROOT . "/public$url")) throw new RuntimeException('File could not be stored.');
    $name = mb_substr(preg_replace('/[^\p{L}\p{N} ._-]/u', '', mb_scrub(basename((string) $file['name']))) ?: "file.$ext", -190);
    keep_file("/public$url");
    $id = insert_id('INSERT INTO media (url, name, mime, size_bytes, width, height) VALUES (?,?,?,?,?,?)', [$url, $name, $mime, $file['size'], $size[0], $size[1]]);
    return q('SELECT * FROM media WHERE id = ?', [$id])->fetch();
}

function page_list(): array
{
    $defs = schema();
    $out = [];
    foreach (q('SELECT * FROM pages ORDER BY sort_order')->fetchAll() as $p) {
        $def = $defs[$p['slug']] ?? null;
        if (!$def) continue;
        $sections = [];
        foreach (q('SELECT * FROM sections WHERE page_id = ? ORDER BY sort_order', [$p['id']]) as $s) {
            $sd = $def['sections'][$s['section_key']] ?? null;
            if ($sd) $sections[] = ['id' => (int) $s['id'], 'key' => $s['section_key'], 'name' => $sd['name'], 'icon' => $sd['icon'], 'fields' => $sd['fields'], 'content' => section_content($p['slug'], $s['section_key'], $s['content']), 'always' => !empty($sd['always']), 'visible' => $s['is_visible'] || !empty($sd['always']), 'updated' => $s['updated_at']];
        }
        $out[] = ['slug' => $p['slug'], 'title' => $p['title'], 'path' => $p['path'], 'icon' => $def['icon'], 'meta_title' => $p['meta_title'], 'meta_description' => $p['meta_description'], 'sections' => $sections];
    }
    return $out;
}

function handle_admin(array $seg, string $method): never
{
    $a = require_admin();
    $aid = (int) $a['id'];
    $id = (int) ($seg[1] ?? 0);
    $route = $method . ' ' . ($seg[0] ?? '') . (isset($seg[2]) ? '/' . $seg[2] : '');

    switch ($route) {
        case 'GET dashboard':
            json_out([
                'enquiries' => (int) q('SELECT COUNT(*) FROM enquiries')->fetchColumn(), 'enquiries_new' => (int) q('SELECT COUNT(*) FROM enquiries WHERE is_read = 0')->fetchColumn(),
                'applications' => (int) q('SELECT COUNT(*) FROM applications')->fetchColumn(), 'applications_new' => (int) q('SELECT COUNT(*) FROM applications WHERE is_read = 0')->fetchColumn(),
                'hidden' => (int) q('SELECT COUNT(*) FROM sections WHERE is_visible = 0')->fetchColumn(), 'media' => (int) q('SELECT COUNT(*) FROM media')->fetchColumn(),
                'smtp_ready' => (bool) Mailer::settings()['enabled'], 'recent' => q('SELECT id, name, subject, created_at, is_read FROM enquiries ORDER BY id DESC LIMIT 5')->fetchAll(),
                'activity' => q('SELECT action, ip, created_at FROM activity_log ORDER BY id DESC LIMIT 8')->fetchAll(),
            ]);
        case 'GET pages':
            json_out(['pages' => page_list(), 'icons' => ICONS]);
        case 'PUT sections':
        case 'PATCH sections':
            $s = q('SELECT s.*, p.slug, p.title FROM sections s JOIN pages p ON p.id = s.page_id WHERE s.id = ?', [$id])->fetch() ?: throw new ApiError(404, 'Section not found.');
            $def = schema()[$s['slug']]['sections'][$s['section_key']];
            $b = body();
            if ($method === 'PATCH') {
                if (!empty($def['always'])) throw new ApiError(422, 'The website needs this section, so it cannot be hidden.');
                if (!is_bool($b['visible'] ?? null)) throw new ApiError(422, 'Choose shown or hidden.');
                q('UPDATE sections SET is_visible = ? WHERE id = ?', [(int) $b['visible'], $id]);
                log_activity(($b['visible'] ? 'Showed' : 'Hid') . " {$s['title']} > {$def['name']}", $aid);
                json_out(['ok' => true]);
            }
            $errors = [];
            $content = validate_fields($def['fields'], is_array($b['content'] ?? null) ? $b['content'] : [], $errors);
            if ($errors) throw new ApiError(422, 'Please correct the highlighted fields.', $errors);
            q('UPDATE sections SET content = ? WHERE id = ?', [json_encode($content, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), $id]);
            log_activity("Edited {$s['title']} > {$def['name']}", $aid);
            json_out(['ok' => true, 'content' => $content]);
        case 'PUT seo':
            $slug = $seg[1] ?? '';
            $p = q('SELECT * FROM pages WHERE slug = ? AND path IS NOT NULL', [$slug])->fetch() ?: throw new ApiError(404, 'Page not found.');
            $b = body();
            $t = clean($b['meta_title'] ?? '');
            $d = clean($b['meta_description'] ?? '');
            check(['meta_title' => rule_text($t, 'a page title', 10, 120, true), 'meta_description' => rule_text($d, 'a description', 50, 320, true)]);
            q('UPDATE pages SET meta_title = ?, meta_description = ? WHERE id = ?', [$t, $d, $p['id']]);
            log_activity("Edited search details of {$p['title']}", $aid);
            json_out(['ok' => true]);
        case 'GET media':
            json_out(q('SELECT * FROM media ORDER BY id DESC')->fetchAll());
        case 'POST media':
            if (empty($_FILES['file'])) throw new ApiError(422, 'Choose a file of 5 MB or smaller.');
            $m = save_media($_FILES['file']);
            log_activity("Uploaded {$m['name']}", $aid);
            json_out($m, 201);
        case 'DELETE media':
            $m = q('SELECT * FROM media WHERE id = ?', [$id])->fetch() ?: throw new ApiError(404, 'File not found.');
            $used = q("SELECT p.title, s.section_key, p.slug FROM sections s JOIN pages p ON p.id = s.page_id WHERE " . (is_pg() ? "POSITION(? IN REPLACE(s.content::text, '\\/', '/')) > 0" : "JSON_SEARCH(s.content, 'one', ?) IS NOT NULL") . ' LIMIT 1', [is_pg() ? "\"{$m['url']}\"" : $m['url']])->fetch();
            if ($used) throw new ApiError(409, "This file is used in {$used['title']} > " . schema()[$used['slug']]['sections'][$used['section_key']]['name'] . '. Choose another one there first.');
            q('DELETE FROM media WHERE id = ?', [$id]);
            forget_file('/public' . $m['url']);
            log_activity("Deleted {$m['name']}", $aid);
            json_out(['ok' => true]);
        case 'GET enquiries':
        case 'GET applications':
            json_out(q("SELECT * FROM {$seg[0]} ORDER BY id DESC LIMIT 500")->fetchAll());
        case 'PATCH enquiries':
        case 'PATCH applications':
            q("UPDATE {$seg[0]} SET is_read = ? WHERE id = ?", [(int) !empty(body()['is_read']), $id]);
            json_out(['ok' => true]);
        case 'DELETE enquiries':
        case 'DELETE applications':
            $row = q("SELECT * FROM {$seg[0]} WHERE id = ?", [$id])->fetch() ?: throw new ApiError(404, 'This entry was already deleted.');
            q("DELETE FROM {$seg[0]} WHERE id = ?", [$id]);
            if (!empty($row['resume_file'])) forget_file('/storage/resumes/' . basename($row['resume_file']));
            log_activity('Deleted ' . ($seg[0] === 'enquiries' ? 'an enquiry' : 'an application'), $aid);
            json_out(['ok' => true]);
        case 'GET applications/resume':
            $r = q('SELECT resume_file, resume_name FROM applications WHERE id = ?', [$id])->fetch();
            $file = $r && $r['resume_file'] ? '/storage/resumes/' . basename($r['resume_file']) : '';
            if ($file === '' || !restore_file($file)) throw new ApiError(404, 'Resume not found.');
            header('Content-Type: application/octet-stream');
            header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode($r['resume_name']));
            header('Content-Length: ' . filesize(ROOT . $file));
            readfile(ROOT . $file);
            exit;
        case 'GET smtp':
            $c = Mailer::settings();
            json_out(['brevo' => uses_brevo(), 'ready' => Mailer::ready($c), 'password' => '', 'has_password' => $c['password'] !== '', 'providers' => MAIL_PROVIDERS] + $c);
        case 'PUT smtp':
            $b = body();
            $old = Mailer::settings();
            if (uses_brevo()) { // only the sender and receiver are needed; the key is in Render
                $c = ['enabled' => !empty($b['enabled']), 'from_email' => clean($b['from_email'] ?? ''), 'from_name' => clean($b['from_name'] ?? ''), 'notify_email' => clean($b['notify_email'] ?? '')];
                check(['from_email' => rule_email($c['from_email']), 'from_name' => rule_text($c['from_name'], 'the sender name', 2, 100, true), 'notify_email' => rule_email($c['notify_email'])]);
                save_setting('smtp', $c + $old);
                log_activity('Updated email settings', $aid);
                json_out(['ok' => true]);
            }
            $provider = clean($b['provider'] ?? '');
            $fixed = $provider !== 'other' ? MAIL_PROVIDERS[$provider] ?? null : null;
            if ($fixed) $b = array_intersect_key($fixed, ['host' => 1, 'port' => 1, 'encryption' => 1]) + $b;
            $c = ['enabled' => !empty($b['enabled']), 'provider' => $provider, 'host' => clean($b['host'] ?? ''), 'port' => clean($b['port'] ?? ''), 'encryption' => clean($b['encryption'] ?? ''), 'username' => clean($b['username'] ?? ''), 'from_email' => clean($b['from_email'] ?? ''), 'from_name' => clean($b['from_name'] ?? ''), 'notify_email' => clean($b['notify_email'] ?? '')];
            $pw = is_string($b['password'] ?? null) ? $b['password'] : '';
            if ($provider === 'google') $pw = str_replace(' ', '', $pw); // Google shows app passwords with spaces
            $sameLogin = $old['password'] !== '' && $c['host'] === $old['host'] && $c['username'] === $old['username']; // never send a saved password to a different server
            check([
                'provider' => isset(MAIL_PROVIDERS[$provider]) ? null : 'Choose your email service.',
                'host' => preg_match('/^(?=.{3,190}$)[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i', $c['host']) ? null : 'Enter the mail server name, for example smtp.gmail.com.',
                'port' => ctype_digit($c['port']) && $c['port'] >= 1 && $c['port'] <= 65535 ? null : 'Enter a port number, usually 587 or 465.',
                'encryption' => in_array($c['encryption'], ['tls', 'ssl', 'none'], true) ? null : 'Choose a security type.',
                'username' => $fixed ? rule_email($c['username']) : rule_text($c['username'], 'the username', 2, 190, false), 'password' => strlen($pw) > 200 ? 'Use at most 200 characters.' : ($c['username'] !== '' && $pw === '' && !$sameLogin ? 'Enter the mail password.' : null),
                'from_email' => rule_email($c['from_email']), 'from_name' => rule_text($c['from_name'], 'the sender name', 2, 100, true), 'notify_email' => rule_email($c['notify_email']),
            ]);
            $c['port'] = (int) $c['port'];
            $c['password'] = $pw !== '' ? encrypt_secret($pw) : ($sameLogin ? $old['password'] : '');
            save_setting('smtp', $c);
            log_activity('Updated SMTP settings', $aid);
            json_out(['ok' => true]);
        case 'POST smtp-test':
            $to = clean(body()['to'] ?? '');
            check(['to' => rule_email($to)]);
            $c = Mailer::settings();
            if (!Mailer::ready($c)) throw new ApiError(409, 'Save the email settings first.');
            too_many('smtp', 20, 60, 'Too many test emails. Try again later.');
            hit('smtp');
            try {
                Mailer::send($c, $to, 'Haadi 360 test email', "This is a test email from your Haadi 360 admin panel.\nYour email settings are working.");
            } catch (RuntimeException $e) {
                throw new ApiError(502, $e->getMessage());
            }
            json_out(['ok' => true]);
        case 'GET settings':
            json_out(setting('site', ['url' => '']));
        case 'PUT settings':
            $u = rtrim(clean(body()['url'] ?? ''), '/');
            check(['url' => $u === '' || preg_match('~^https?://[a-z0-9.-]+(:\d+)?$~i', $u) ? null : 'Enter only the website address, for example https://www.haadi360.com']);
            save_setting('site', ['url' => $u]);
            log_activity('Updated website settings', $aid);
            json_out(['ok' => true]);
        case 'POST two-step-confirm': // turn on (step 2): the code proves the phone is set up
            too_many('code', 5, 15, 'Too many attempts. Try again in 15 minutes.');
            $secret = $_SESSION['new_secret'] ?? '';
            if ($a['totp_enabled'] || $secret === '') throw new ApiError(409, 'Start the two-step setup again.');
            $code = str_replace(' ', '', clean(body()['code'] ?? ''));
            check(['code' => $code === '' ? 'Enter the security code.' : null]);
            $step = totp_match($secret, $code);
            if (!$step) { hit('code'); throw new ApiError(422, 'That code is not correct.', ['code' => 'That code does not match. Check the time on your phone and try the newest code.']); }
            q('UPDATE admins SET totp_secret = ?, totp_enabled = 1, totp_last_step = ?, session_version = session_version + 1 WHERE id = ?', [encrypt_secret($secret), $step, $aid]);
            $_SESSION['version'] = (int) $a['session_version'] + 1;
            unset($_SESSION['new_secret']);
            log_activity('Turned on two-step verification', $aid);
            json_out(['recovery_codes' => new_recovery_codes($aid)]);
        case 'POST password':
        case 'POST two-step':
            too_many('reauth', 5, 15, 'Too many attempts. Try again in 15 minutes.');
            $b = body();
            $cur = is_string($b['current'] ?? null) ? $b['current'] : '';
            if (!password_verify($cur, $a['password_hash'])) { hit('reauth'); throw new ApiError(422, 'Please correct the highlighted fields.', ['current' => 'The current password is incorrect.']); }
            if ($route === 'POST two-step') { // turn on (step 1), turn off, or new recovery codes
                $task = $b['task'] ?? '';
                if ($task === 'on') {
                    if ($a['totp_enabled']) throw new ApiError(409, 'Two-step verification is already on.');
                    $_SESSION['new_secret'] = base32_encode(random_bytes(20));
                    json_out(['secret' => $_SESSION['new_secret'], 'uri' => totp_uri($a['username'], $_SESSION['new_secret'])]);
                }
                if (!$a['totp_enabled']) throw new ApiError(409, 'Two-step verification is off.');
                if ($task === 'off') {
                    q('UPDATE admins SET totp_enabled = 0, totp_secret = NULL, totp_last_step = 0, recovery_codes = NULL, session_version = session_version + 1 WHERE id = ?', [$aid]);
                    $_SESSION['version'] = (int) $a['session_version'] + 1;
                    log_activity('Turned off two-step verification', $aid);
                    json_out(['ok' => true]);
                }
                if ($task !== 'codes') throw new ApiError(422, 'Unknown action.');
                json_out(['recovery_codes' => new_recovery_codes($aid)]);
            }
            $new = is_string($b['password'] ?? null) ? $b['password'] : '';
            check([
                'password' => strlen($new) > 72 ? 'Use at most 72 characters.' : (strlen($new) < 10 || !preg_match('/[a-z]/', $new) || !preg_match('/[A-Z]/', $new) || !preg_match('/\d/', $new) ? 'Use at least 10 characters with an uppercase letter, a lowercase letter and a number.' : ($new === $cur ? 'Choose a password you have not used here.' : null)),
                'confirm' => ($b['confirm'] ?? '') === $new ? null : 'The passwords do not match.',
            ]);
            q('UPDATE admins SET password_hash = ?, password_changed = 1, session_version = session_version + 1 WHERE id = ?', [password_hash($new, PASSWORD_BCRYPT, ['cost' => 12]), $aid]);
            $_SESSION['version'] = (int) $a['session_version'] + 1;
            log_activity('Changed the admin password', $aid);
            json_out(['ok' => true]);
    }
    throw new ApiError(404, 'Not found.');
}
