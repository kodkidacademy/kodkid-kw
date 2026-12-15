<?php
// Membuka http://localhost/wk diarahkan ke server game (Node.js).
$port = 3000;
$env = __DIR__ . '/.env';
if (is_file($env) && preg_match('/^\s*PORT\s*=\s*(\d+)/m', file_get_contents($env), $m)) $port = (int) $m[1];
$host = preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? 'localhost');
if (!preg_match('/^[A-Za-z0-9.-]+$/', $host)) $host = 'localhost';
$s = @fsockopen('127.0.0.1', $port, $e, $t, 1);
if ($s) { fclose($s); header("Location: http://$host:$port/"); exit; }
?><!DOCTYPE html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>KW - Konoha Wrestling</title>
<body style="font:18px/1.5 sans-serif;max-width:34em;margin:12vh auto;padding:0 20px;color:#16306f;background:#fbf5e3"><h1>Server game belum jalan</h1>
<p>Klik dua kali <b>mulai.bat</b> di folder <code>htdocs/wk</code>, lalu muat ulang halaman ini.</p></body></html>
