<?php
declare(strict_types=1);

const ICONS = ['graduation', 'handshake', 'trending', 'users', 'star', 'award', 'presentation', 'engineer', 'institution', 'location', 'mail', 'phone', 'globe', 'briefcase', 'target', 'heart', 'shield', 'clock', 'book', 'lightbulb'];

function clean(mixed $v): string
{
    if (!is_scalar($v)) return '';
    $v = mb_scrub((string) $v, 'UTF-8');
    $v = str_replace("\r\n", "\n", $v);
    return trim(preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', $v) ?? '');
}

function valid_url(string $u): bool
{
    if (preg_match('/[\s"<>\\\\]/', $u)) return false;
    return (bool) preg_match('~^(/(?!/)|#[\w-]+$|https?://[^/]+|mailto:[^@]+@[^@]+\.[a-z]{2,}|tel:\+?[0-9-]{5,20}$)~i', $u);
}

function valid_date(string $d): bool
{
    $p = DateTime::createFromFormat('!Y-m-d', $d);
    return $p && $p->format('Y-m-d') === $d;
}

/** The position or the searched place in a Google Maps address, or null when it has neither. */
function map_from_url(string $url): ?string
{
    $n = '(-?\d{1,3}(?:\.\d+)?)';
    parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
    $u = rawurldecode($url);
    $pin = fn(string $lat, string $lng) => abs((float) $lat) <= 90 && abs((float) $lng) <= 180 ? "$lat, $lng" : null;
    if (preg_match("/!3d$n!4d$n/", $u, $m)) return $pin($m[1], $m[2]);
    $asked = '';
    foreach (['q', 'query', 'destination', 'll'] as $k) {
        if (!is_string($query[$k] ?? null) || $query[$k] === '') continue;
        if (preg_match("/^(?:loc:)?\s*$n\s*,\s*$n$/", $query[$k], $m)) return $pin($m[1], $m[2]);
        $asked = $asked ?: $query[$k];
    }
    if (preg_match("#/maps/(?:search|place)/$n,\s*\+?$n#", $u, $m)) return $pin($m[1], $m[2]);
    if (preg_match("/!2d$n!3d$n/", $u, $m)) return $pin($m[2], $m[1]); // "Embed a map" links
    if (preg_match("/@$n,$n/", $u, $m)) return $pin($m[1], $m[2]);
    if ($asked === '' && preg_match('#/maps/(?:place|search)/([^/@?]+)#', $url, $m)) $asked = urldecode($m[1]);
    $asked = clean($asked);
    return $asked === '' ? null : 'https://www.google.com/maps?q=' . rawurlencode(mb_substr($asked, 0, 200));
}

/** Turns coordinates, a Google Maps link or its embed code into "latitude, longitude" (or a search link). Null when it cannot be used. */
function map_location(string $v): ?string
{
    if (preg_match('/^\(?\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\)?$/', $v, $m)) return abs((float) $m[1]) <= 90 && abs((float) $m[2]) <= 180 ? "$m[1], $m[2]" : null;
    if (preg_match('/<iframe[^>]+src="([^"]+)"/i', $v, $m)) $v = html_entity_decode($m[1]);
    elseif (preg_match('#https?://\S+#', $v, $m)) $v = $m[0]; // phones share the name together with the link
    for ($i = 0; $i < 4; $i++) { // short links lead to the full address; only Google's own addresses are ever opened
        $p = parse_url($v);
        $host = strtolower($p['host'] ?? '');
        if (!in_array($p['scheme'] ?? '', ['http', 'https'], true) || isset($p['port']) || isset($p['user'])) return null;
        if (preg_match('/^(www\.|maps\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2})$/', $host)) return str_starts_with($host, 'maps.') || str_starts_with($p['path'] ?? '', '/maps') ? map_from_url($v) : null;
        if ($host !== 'maps.app.goo.gl' && !($host === 'goo.gl' && str_starts_with($p['path'] ?? '', '/maps/'))) return null;
        $h = curl_init(preg_replace('/^http:/', 'https:', $v));
        curl_setopt_array($h, [CURLOPT_RETURNTRANSFER => true, CURLOPT_NOBODY => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 8, CURLOPT_PROTOCOLS => CURLPROTO_HTTPS]);
        curl_exec($h);
        $v = (string) curl_getinfo($h, CURLINFO_REDIRECT_URL);
    }
    return null;
}

/** Validates one section against its field list. Returns clean content; fills $errors with path => message. */
function validate_fields(array $fields, array $data, array &$errors, string $path = ''): array
{
    $out = [];
    foreach ($fields as $f) {
        $k = $f['key'];
        $at = $path . $k;
        $label = $f['label'];
        $v = $data[$k] ?? null;

        if ($f['type'] === 'bool') { $out[$k] = (bool) $v; continue; }

        if ($f['type'] === 'list' || $f['type'] === 'strings') {
            $rows = is_array($v) ? array_values($v) : [];
            $max = $f['maxItems'] ?? 30;
            if (count($rows) > $max) $errors[$at] = "$label: at most $max items are allowed.";
            if (count($rows) < ($f['min'] ?? 0)) $errors[$at] = "$label: add at least {$f['min']}.";
            $out[$k] = [];
            foreach (array_slice($rows, 0, $max) as $i => $row) {
                if ($f['type'] === 'strings') {
                    $s = clean($row);
                    if ($s === '') $errors["$at.$i"] = 'This cannot be empty.';
                    elseif (mb_strlen($s) > 300) $errors["$at.$i"] = 'Use at most 300 characters.';
                    $out[$k][] = $s;
                } else {
                    $out[$k][] = validate_fields($f['fields'], is_array($row) ? $row : [], $errors, "$at.$i.");
                }
            }
            continue;
        }

        $s = clean($v);
        $out[$k] = $s;
        if ($s === '') {
            if (!empty($f['required'])) $errors[$at] = "$label is required.";
            continue;
        }
        $max = $f['max'] ?? ($f['type'] === 'textarea' ? 2000 : 200);
        if (mb_strlen($s) > $max) { $errors[$at] = "Use at most $max characters."; continue; }
        $err = match ($f['type']) {
            'url' => valid_url($s) ? null : 'Enter a page like /contact or a full address starting with https://',
            'image' => preg_match('#^/uploads/[\w-]+\.(webp|png|jpe?g|gif)$#', $s) ? null : 'Choose an image from the media library.',
            'pdf' => preg_match('#^/uploads/[\w-]+\.pdf$#D', $s) ? null : 'Choose a PDF from the media library.',
            'icon' => in_array($s, ICONS, true) ? null : 'Choose an icon from the list.',
            'select' => in_array($s, $f['options'], true) ? null : 'Choose an option from the list.',
            'date' => valid_date($s) ? null : 'Enter a valid date.',
            'phone' => preg_match('/^\+[1-9]\d{9,14}$/', $s) ? null : 'Enter the number with its country code, for example +919344681820.',
            'map' => ($map = map_location($s)) !== null ? null : 'This location could not be read. In Google Maps, right-click your office, choose the numbers at the top and paste them here, for example 10.7905, 78.7047.',
            default => null,
        };
        if ($f['type'] === 'map' && !$err) $out[$k] = $map;
        if ($err) $errors[$at] = $err;
    }
    return $out;
}

/* ---------- visitor forms: each rule returns an error message or null ---------- */
function rule_name(string $v): ?string
{
    if ($v === '') return form_text('name_empty');
    if (!preg_match("/^[\p{L}\p{M}]+(?: [\p{L}\p{M}]+)*$/u", $v)) return form_text('name_letters');
    if (mb_strlen(str_replace(' ', '', $v)) < 3) return form_text('name_short');
    return mb_strlen($v) > 80 ? form_text('too_long', 80) : null;
}
function rule_email(string $v): ?string
{
    if ($v === '') return form_text('email_empty');
    return strlen($v) <= 190 && filter_var($v, FILTER_VALIDATE_EMAIL) && preg_match('/\.[a-z]{2,}$/i', $v) ? null : form_text('email_wrong');
}
function rule_mobile(string $v): ?string
{
    if ($v === '') return form_text('mobile_empty');
    return preg_match('/^(?:(?:\+91)?[6-9]\d{9}|\+(?!91)[1-9]\d{9,14})$/D', $v) && !preg_match('/(\d)\1{9}$/', $v) ? null : form_text('mobile_wrong');
}
function rule_text(string $v, string $label, int $min, int $max, bool $required): ?string
{
    if ($v === '') return $required ? "Enter $label." : null;
    if (mb_strlen($v) < $min) return form_text('too_short', $min);
    return mb_strlen($v) > $max ? form_text('too_long', $max) : null;
}
function rule_words(string $v, string $label, int $min, int $max, bool $required): ?string
{
    return rule_text($v, $label, $min, $max, $required) ?? ($v !== '' && !preg_match('/\p{L}/u', $v) ? form_text('words') : null);
}
function rule_organization(string $v): ?string
{
    return rule_text($v, 'your organization', 2, 120, false) ?? ($v !== '' && !preg_match('/[\p{L}\p{N}]/u', $v) ? form_text('organization_wrong') : null);
}
function rule_letters(string $v, string $label): ?string
{
    if ($v === '') return null;
    if (!preg_match("/^[\p{L}\p{M}][\p{L}\p{M} ,.'-]*$/u", $v)) return form_text('location_wrong');
    return rule_text($v, $label, 2, 120, false);
}
function rule_experience(string $v): ?string
{
    if ($v === '') return null;
    return preg_match('/^\d{1,2}(\.\d)?$/', $v) && (float) $v <= 60 ? null : form_text('experience_wrong');
}
function rule_choice(string $v, array $options, string $message, bool $required = true): ?string
{
    if ($v === '') return $required ? $message : null;
    return in_array($v, $options, true) ? null : $message;
}
function mobile_clean(string $v): string { return preg_replace('/[\s()-]/', '', $v); }
