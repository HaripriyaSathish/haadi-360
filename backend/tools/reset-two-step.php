<?php
/** Lost phone and recovery codes? Run: php backend/tools/reset-two-step.php  This turns two-step verification off. Turn it on again in Account & security. */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') exit;
require __DIR__ . '/../src/core.php';
$user = $argv[1] ?? 'admin';
$n = q('UPDATE admins SET totp_enabled = 0, totp_secret = NULL, totp_last_step = 0, recovery_codes = NULL, session_version = session_version + 1 WHERE username = ?', [$user])->rowCount();
echo $n ? "Two-step verification was reset for '$user'.\n" : "No admin named '$user'.\n";
