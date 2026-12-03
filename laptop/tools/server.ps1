# The Grand Quiz phone-play server for Windows. Needs nothing installed: it runs on the PowerShell that comes with Windows.
# "Play The Grand Quiz.bat" starts it. It serves the game at http://localhost:8777/ and lets phones on the same Wi-Fi
# join at http://<this laptop's address>:8777/phone. Nothing leaves your home network. Close this window to stop it.
# Same protocol as tools/phone-server.js (the Node version the tests use).
param([int]$Port = 8777)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Host.UI.RawUI.WindowTitle = 'The Grand Quiz - phone server (close to stop)'

$Types = @{ '.html'='text/html; charset=utf-8'; '.js'='text/javascript; charset=utf-8'; '.css'='text/css'; '.json'='application/json';
  '.mp3'='audio/mpeg'; '.wav'='audio/wav'; '.ogg'='audio/ogg'; '.png'='image/png'; '.svg'='image/svg+xml'; '.ico'='image/x-icon'; '.webmanifest'='application/manifest+json' }

function Get-LanIPs {
  $ips = @()
  # best: adapters with a default gateway (the real Wi-Fi/Ethernet), which skips VirtualBox/Hyper-V/VPN host-only adapters
  try {
    $gw = @(Get-NetIPConfiguration -ErrorAction Stop | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' -and $_.NetAdapter.HardwareInterface -and $_.InterfaceDescription -notmatch 'Virtual|VMware|Hyper-V|TAP|VPN|Tailscale|ZeroTier|Mullvad|Tunnel|WireGuard|Wintun|OpenVPN' } |
      ForEach-Object { $_.IPv4Address | ForEach-Object { $_.IPAddress } } | Where-Object { $_ -and $_ -notlike '169.254.*' })
    if ($gw.Count -gt 0) { return $gw }
  } catch { }
  try {
    $ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop | Where-Object {
      $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.IPAddress -notlike '192.168.56.*' -and $_.PrefixOrigin -ne 'WellKnown' -and
      $_.InterfaceAlias -notmatch 'vEthernet|VirtualBox|VMware|Hyper-V|Loopback|WSL|Bluetooth|Tailscale|ZeroTier|Mullvad|WireGuard|Wintun|OpenVPN|Tunnel' } |
      ForEach-Object { $_.IPAddress })
  } catch {
    $ips = @([System.Net.Dns]::GetHostAddresses([System.Net.Dns]::GetHostName()) | Where-Object { $_.AddressFamily -eq 'InterNetwork' -and -not $_.ToString().StartsWith('127.') } | ForEach-Object { $_.ToString() })
  }
  # home Wi-Fi addresses first
  return @($ips | Sort-Object { if ($_ -like '192.168.*') {0} elseif ($_ -like '10.*') {1} elseif ($_ -match '^172\.(1[6-9]|2\d|3[01])\.') {2} else {5} })
}

# open the listening socket (try the next ports if 8777 is taken)
$listener = $null
for ($i = 0; $i -lt 10; $i++) {
  try { $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $Port); $listener.Start(); break }
  catch { $listener = $null; $Port++ }
}
if (-not $listener) {
  Write-Host 'Could not start phone play (no free port). Opening the game without it.'
  Start-Process (Join-Path $Root 'index.html'); Start-Sleep 5; exit 1
}

$ips = @(Get-LanIPs)
$joinUrl = $null; if ($ips.Count -gt 0) { $joinUrl = "http://$($ips[0]):$Port/phone" }
Write-Host ''
Write-Host '  THE GRAND QUIZ  -  phone play is on' -ForegroundColor Yellow
Write-Host "  Game:   http://localhost:$Port/"
if ($joinUrl) { Write-Host "  Phones: $joinUrl   (or scan the QR code in the game)" -ForegroundColor Cyan }
else { Write-Host '  No Wi-Fi address found, so phones cannot join. The game still works on this laptop.' }
Write-Host ''
Write-Host '  If Windows asks about the firewall, tick "Private networks" and press Allow,'
Write-Host '  otherwise phones cannot reach the game. Keep this window open while you play.'
Write-Host ''
Start-Process "http://localhost:$Port/"

$state = [System.Text.Encoding]::UTF8.GetBytes('{"none":1}'); $ver = '0'
$inbox = New-Object System.Collections.Generic.List[string]
$seen = @{}
$utf8 = New-Object System.Text.UTF8Encoding($false)
$infoStarted = Get-Date

function Send-Response($stream, [int]$code, [byte[]]$body, [string]$type, [hashtable]$extra) {
  $reason = @{200='OK';204='No Content';206='Partial Content';400='Bad Request';403='Forbidden';404='Not Found';405='Method Not Allowed';413='Too Large'}[$code]
  $h = "HTTP/1.1 $code $reason`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nAccess-Control-Allow-Origin: *`r`n"
  if ($extra) { foreach ($k in $extra.Keys) { $h += "${k}: $($extra[$k])`r`n" } }
  if (-not ($extra -and $extra.ContainsKey('Cache-Control'))) { $h += "Cache-Control: no-store`r`n" }
  $h += "`r`n"
  $hb = [System.Text.Encoding]::ASCII.GetBytes($h)
  $stream.Write($hb, 0, $hb.Length)
  if ($body.Length -gt 0) { $stream.Write($body, 0, $body.Length) }
}
function Send-Text($stream, [int]$code, [string]$text, [string]$type = 'application/json') { Send-Response $stream $code ($utf8.GetBytes($text)) $type $null }

function Handle-Client($client) {
  $client.ReceiveTimeout = 3000; $client.SendTimeout = 10000; $client.NoDelay = $true
  $stream = $client.GetStream()
  # read the request head (up to the blank line)
  $buf = New-Object byte[] 65536; $got = 0; $headEnd = -1
  while ($headEnd -lt 0) {
    $n = $stream.Read($buf, $got, $buf.Length - $got); if ($n -le 0) { return }
    $got += $n
    for ($k = [Math]::Max(0, $got - $n - 3); $k -le $got - 4; $k++) { if ($buf[$k] -eq 13 -and $buf[$k+1] -eq 10 -and $buf[$k+2] -eq 13 -and $buf[$k+3] -eq 10) { $headEnd = $k; break } }
    if ($got -ge $buf.Length -and $headEnd -lt 0) { Send-Text $stream 413 '{}'; return }
  }
  $head = [System.Text.Encoding]::ASCII.GetString($buf, 0, $headEnd)
  $lines = $head -split "`r`n"
  $first = $lines[0] -split ' '
  if ($first.Count -lt 2) { Send-Text $stream 400 '{}'; return }
  $method = $first[0]; $target = $first[1]
  $headers = @{}
  foreach ($l in $lines[1..($lines.Count-1)]) { $c = $l.IndexOf(':'); if ($c -gt 0) { $headers[$l.Substring(0,$c).Trim().ToLower()] = $l.Substring($c+1).Trim() } }
  # body (small JSON only)
  $bodyText = ''
  $len = 0; if ($headers.ContainsKey('content-length')) { $len = [int]$headers['content-length'] }
  if ($len -gt 250000) { Send-Text $stream 413 '{}'; return }
  if ($len -gt 0) {
    $body = New-Object byte[] $len; $have = $got - ($headEnd + 4)
    if ($have -gt 0) { [Array]::Copy($buf, $headEnd + 4, $body, 0, [Math]::Min($have, $len)) }
    while ($have -lt $len) { $n = $stream.Read($body, $have, $len - $have); if ($n -le 0) { break }; $have += $n }
    $bodyText = $utf8.GetString($body, 0, [Math]::Min($have, $len))
  }
  $path = $target; $query = ''
  $q = $target.IndexOf('?'); if ($q -ge 0) { $path = $target.Substring(0, $q); $query = $target.Substring($q + 1) }
  $qs = @{}; foreach ($pair in ($query -split '&')) { $e = $pair.IndexOf('='); if ($e -gt 0) { $qs[$pair.Substring(0,$e)] = [Uri]::UnescapeDataString($pair.Substring($e+1)) } }
  $remote = $client.Client.RemoteEndPoint.Address
  $isLocal = [System.Net.IPAddress]::IsLoopback($remote)

  if ($path -eq '/api/info') {
    $ipsNow = @(Get-LanIPs); $u = 'null'; if ($ipsNow.Count -gt 0) { $u = '"http://' + $ipsNow[0] + ':' + $Port + '/phone"' }
    $list = ($ipsNow | ForEach-Object { '"' + $_ + '"' }) -join ','
    Send-Text $stream 200 ('{"ok":1,"port":' + $Port + ',"ips":[' + $list + '],"url":' + $u + '}'); return
  }
  if ($path -eq '/api/state' -and $method -eq 'POST') {
    if (-not $isLocal) { Send-Text $stream 403 '{"err":"host only"}'; return }
    $script:state = $utf8.GetBytes($bodyText); if ($qs.ContainsKey('v')) { $script:ver = $qs['v'] } else { $script:ver = [string][DateTime]::Now.Ticks }
    Send-Text $stream 200 '{"ok":1}'; return
  }
  if ($path -eq '/api/state') {
    if ($qs.ContainsKey('d')) { $d = $qs['d']; if ($d.Length -gt 40) { $d = $d.Substring(0,40) }; $script:seen[$d] = [DateTime]::UtcNow }
    if ($qs.ContainsKey('v') -and $qs['v'] -eq $script:ver) { Send-Response $stream 204 (New-Object byte[] 0) 'application/json' $null; return }
    Send-Response $stream 200 $script:state 'application/json' $null; return
  }
  if ($path -eq '/api/act' -and $method -eq 'POST') {
    if ($bodyText.Length -gt 4000 -or -not $bodyText.Trim().StartsWith('{')) { Send-Text $stream 400 '{"err":"bad"}'; return }
    try { $null = ConvertFrom-Json $bodyText } catch { Send-Text $stream 400 '{"err":"bad json"}'; return }
    $script:inbox.Add($bodyText.Trim()); if ($script:inbox.Count -gt 200) { $script:inbox.RemoveAt(0) }
    Send-Text $stream 200 '{"ok":1}'; return
  }
  if ($path -eq '/api/inbox') {
    if (-not $isLocal) { Send-Text $stream 403 '{"err":"host only"}'; return }
    $now = [DateTime]::UtcNow; $parts = @()
    foreach ($k in @($script:seen.Keys)) { $ago = [int]($now - $script:seen[$k]).TotalMilliseconds; if ($ago -gt 600000) { $script:seen.Remove($k) } else { $parts += ('"' + ($k -replace '[^A-Za-z0-9_-]','') + '":' + $ago) } }
    $out = '{"acts":[' + ($script:inbox -join ',') + '],"seen":{' + ($parts -join ',') + '}}'
    $script:inbox.Clear()
    Send-Text $stream 200 $out; return
  }
  if ($method -ne 'GET' -and $method -ne 'HEAD') { Send-Text $stream 405 '{}'; return }

  # static files from the game folder
  $f = $path
  if ($f -eq '/') { $f = '/index.html' } elseif ($f -eq '/phone' -or $f -eq '/phone/') { $f = '/phone.html' }
  $f = [Uri]::UnescapeDataString($f)
  $ext = [System.IO.Path]::GetExtension($f).ToLower()
  if (-not $Types.ContainsKey($ext) -or $f.Contains('..') -or $f -match '^/tools/') { Send-Text $stream 404 'not found' 'text/plain'; return }
  $fp = Join-Path $Root ($f.TrimStart('/').Replace('/', '\'))
  if (-not (Test-Path -LiteralPath $fp -PathType Leaf)) { Send-Text $stream 404 'not found' 'text/plain'; return }
  $bytes = [System.IO.File]::ReadAllBytes($fp)
  $cc = 'max-age=60'; if ($ext -eq '.html') { $cc = 'no-store' }
  $extra = @{ 'Accept-Ranges'='bytes'; 'Cache-Control'=$cc }
  if ($method -eq 'HEAD') { $extra['X-Length'] = $bytes.Length; Send-Response $stream 200 (New-Object byte[] 0) $Types[$ext] $extra; return }
  if ($headers.ContainsKey('range') -and $headers['range'] -match 'bytes=(\d*)-(\d*)') {
    $s = 0; if ($Matches[1]) { $s = [int64]$Matches[1] }
    $en = $bytes.Length - 1; if ($Matches[2]) { $en = [Math]::Min([int64]$Matches[2], $bytes.Length - 1) }
    if ($s -gt $en) { $s = 0 }
    $part = New-Object byte[] ($en - $s + 1); [Array]::Copy($bytes, $s, $part, 0, $part.Length)
    $extra['Content-Range'] = "bytes $s-$en/$($bytes.Length)"
    Send-Response $stream 206 $part $Types[$ext] $extra; return
  }
  Send-Response $stream 200 $bytes $Types[$ext] $extra
}

try {
  while ($true) {
    if (-not $listener.Pending()) { Start-Sleep -Milliseconds 4; continue }
    $client = $listener.AcceptTcpClient()
    try { Handle-Client $client } catch { } finally { try { $client.GetStream().Flush() } catch { }; $client.Close() }
  }
} finally { $listener.Stop() }
