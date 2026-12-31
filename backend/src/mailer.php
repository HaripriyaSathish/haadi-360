<?php
declare(strict_types=1);

/** Email services offered in the admin panel. Choosing one fills in the server details. */
const MAIL_PROVIDERS = [
    'hostinger' => ['name' => 'Hostinger', 'host' => 'smtp.hostinger.com', 'port' => 465, 'encryption' => 'ssl', 'help' => 'Use the full email address you created in Hostinger (hPanel > Emails) and that mailbox password.'],
    'google' => ['name' => 'Google', 'host' => 'smtp.gmail.com', 'port' => 587, 'encryption' => 'tls', 'help' => 'For Gmail and Google Workspace. Turn on 2-Step Verification in your Google account, create an App password, and use that 16-letter password here. Your normal Google password will not work.'],
    'microsoft' => ['name' => 'Microsoft', 'host' => 'smtp.office365.com', 'port' => 587, 'encryption' => 'tls', 'help' => 'For Microsoft 365 business email. Your Microsoft 365 administrator must allow "Authenticated SMTP" with a password for this mailbox; Microsoft turns it off by default. Personal Outlook.com and Hotmail addresses are not supported.'],
    'zoho' => ['name' => 'Zoho Mail', 'host' => 'smtppro.zoho.in', 'port' => 465, 'encryption' => 'ssl', 'help' => 'For business email on Zoho India. If two-factor sign-in is on, create an app password in Zoho. For accounts outside India choose Other and enter smtppro.zoho.com.'],
    'godaddy' => ['name' => 'GoDaddy', 'host' => 'smtpout.secureserver.net', 'port' => 465, 'encryption' => 'ssl', 'help' => 'For GoDaddy Professional Email. If your GoDaddy email is Microsoft 365, choose Microsoft instead.'],
    'other' => ['name' => 'Other', 'host' => '', 'port' => 587, 'encryption' => 'tls', 'help' => 'Your email company can give you the server name, port and security type.'],
];

/** On Render the mail ports are blocked, so emails go through Brevo's web API. Without BREVO_API_KEY (on this computer) the SMTP settings are used. */
function uses_brevo(): bool
{
    return env('BREVO_API_KEY') !== '';
}

/** Small SMTP client: STARTTLS / SSL, AUTH LOGIN, plain-text UTF-8 mail. */
class Mailer
{
    private $s;

    public static function settings(): array
    {
        return setting('smtp', ['enabled' => false, 'provider' => '', 'host' => '', 'port' => 587, 'encryption' => 'tls', 'username' => '', 'password' => '', 'from_email' => '', 'from_name' => 'Haadi 360 Consultants LLP', 'notify_email' => '']);
    }

    public static function send(array $c, string $to, string $subject, string $text, string $replyTo = ''): void
    {
        if (uses_brevo()) self::brevo($c, $to, $subject, $text, $replyTo);
        else (new self())->deliver($c, $to, $subject, $text, $replyTo);
    }

    /** True when the settings needed to send an email are saved. */
    public static function ready(array $c): bool
    {
        return uses_brevo() ? $c['from_email'] !== '' : $c['host'] !== '';
    }

    private static function brevo(array $c, string $to, string $subject, string $text, string $replyTo): void
    {
        $mail = ['sender' => ['name' => $c['from_name'], 'email' => $c['from_email']], 'to' => [['email' => $to]], 'subject' => mb_substr(preg_replace('/[\r\n]+/', ' ', $subject), 0, 150), 'textContent' => $text];
        if ($replyTo !== '') $mail['replyTo'] = ['email' => $replyTo];
        $h = curl_init(env('BREVO_API_URL', 'https://api.brevo.com/v3/smtp/email'));
        curl_setopt_array($h, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 10, CURLOPT_TIMEOUT => 15, CURLOPT_POSTFIELDS => json_encode($mail, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), CURLOPT_HTTPHEADER => ['api-key: ' . env('BREVO_API_KEY'), 'Content-Type: application/json', 'Accept: application/json']]);
        $reply = curl_exec($h);
        $status = (int) curl_getinfo($h, CURLINFO_RESPONSE_CODE);
        if ($reply === false) throw new RuntimeException('Could not connect to Brevo. Try again in a moment.');
        if ($status === 401) throw new RuntimeException('Brevo did not accept the API key. Check BREVO_API_KEY in Render, and in Brevo check Security > Authorized IPs.');
        if ($status < 200 || $status > 299) throw new RuntimeException('Brevo reply: ' . mb_substr((string) (json_decode($reply, true)['message'] ?? "error $status"), 0, 200));
    }

    private function deliver(array $c, string $to, string $subject, string $text, string $replyTo): void
    {
        $line = fn(string $v) => preg_replace('/[\r\n]+/', ' ', $v);
        $ctx = stream_context_create(['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => $c['host']]]);
        $target = ($c['encryption'] === 'ssl' ? 'ssl://' : 'tcp://') . $c['host'] . ':' . $c['port'];
        $this->s = @stream_socket_client($target, $no, $err, 10, STREAM_CLIENT_CONNECT, $ctx);
        if (!$this->s) throw new RuntimeException('Could not connect to ' . $c['host'] . ' on port ' . $c['port'] . '. Check the host, port and security type.');
        stream_set_timeout($this->s, 10);
        try {
            $this->expect(220);
            $this->cmd('EHLO haadi360', 250);
            if ($c['encryption'] === 'tls') {
                $this->cmd('STARTTLS', 220);
                if (!@stream_socket_enable_crypto($this->s, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) throw new RuntimeException('The secure (TLS) connection could not be started.');
                $this->cmd('EHLO haadi360', 250);
            }
            if ($c['username'] !== '') {
                $this->cmd('AUTH LOGIN', 334);
                $this->cmd(base64_encode($c['username']), 334);
                $this->cmd(base64_encode(decrypt_secret($c['password'])), 235, 'The mail server rejected the username or password.');
            }
            $this->cmd('MAIL FROM:<' . $line($c['from_email']) . '>', 250);
            $this->cmd('RCPT TO:<' . $line($to) . '>', 250);
            $this->cmd('DATA', 354);
            $enc = fn(string $v) => '=?UTF-8?B?' . base64_encode($line($v)) . '?=';
            $headers = [
                'Date: ' . date('r'), 'From: ' . $enc($c['from_name']) . ' <' . $line($c['from_email']) . '>', 'To: <' . $line($to) . '>',
                'Subject: ' . $enc(mb_substr($subject, 0, 150)), 'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . substr(strrchr($line($c['from_email']), '@') ?: '@localhost', 1) . '>',
                'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64',
            ];
            if ($replyTo !== '') $headers[] = 'Reply-To: <' . $line($replyTo) . '>';
            fwrite($this->s, implode("\r\n", $headers) . "\r\n\r\n" . chunk_split(base64_encode($text)) . "\r\n.\r\n");
            $this->expect(250);
            @fwrite($this->s, "QUIT\r\n");
        } finally {
            fclose($this->s);
        }
    }

    private function cmd(string $c, int $code, string $message = ''): void
    {
        fwrite($this->s, $c . "\r\n");
        $this->expect($code, $message);
    }

    private function expect(int $code, string $message = ''): void
    {
        $reply = '';
        while (($l = fgets($this->s, 1024)) !== false) {
            $reply .= $l;
            if (strlen($l) < 4 || $l[3] !== '-') break;
        }
        if ((int) substr($reply, 0, 3) !== $code) throw new RuntimeException($message ?: 'Mail server reply: ' . (mb_substr(trim(mb_scrub($reply)), 0, 200) ?: 'no answer (timed out).'));
    }
}

/** Sends the notification if SMTP is on. Never breaks the visitor's submission. */
function notify(string $table, int $id, string $subject, array $lines, string $replyTo): void
{
    $c = Mailer::settings();
    $status = 'not configured';
    if ($c['enabled'] && Mailer::ready($c)) {
        try {
            $text = '';
            foreach ($lines as $k => $v) if ((string) $v !== '') $text .= "$k: $v\n";
            Mailer::send($c, $c['notify_email'], $subject, $text, $replyTo);
            $status = 'sent';
        } catch (Throwable $e) {
            error_log('Mail failed: ' . $e->getMessage());
            $status = 'failed';
        }
    }
    q("UPDATE $table SET mail_status = ? WHERE id = ?", [$status, $id]);
}
