# The Grand Quiz phone-play server for Windows. Needs nothing installed: it runs on the PowerShell that comes with Windows (5.1).
# "Play The Grand Quiz.bat" starts it. It serves the game at http://localhost:8777/ and lets phones on the same Wi-Fi
# join at http://<this laptop's address>:8777/phone (or http://<address>:8777/JACK, the room word). Nothing leaves your home network.
# Close this window to stop it.
# Same protocol as tools/phone-server.js (the Node version the tests use). Routes:
#   GET  /api/info            {ok,port,ips,url,word,join,addr}: url = QR link (/phone), word = room word, join = typed link (/<WORD>), addr = ip:port
#   POST /api/state?v=        laptop only: the game snapshot phones read
#   GET  /api/state?d=&v=     phones: the snapshot (204 when v is unchanged)
#   POST /api/act             phones: a tap/answer; a resend with the same "aid" (answer id) still waiting in the inbox is dropped
#   GET  /api/inbox           laptop only: {acts:[...],seen:{dev:msAgo}}
#   GET  /<WORD> or /join     redirect to /phone (room word, any letter case)
# Each phone is served on its own background worker (a small pool of PowerShell runspaces), so one phone on a weak signal
# can't hold up the others. -Single (or GQ_SINGLE=1) falls back to the old one-at-a-time loop.
param([int]$Port = 8777, [switch]$Single)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$Host.UI.RawUI.WindowTitle = 'The Grand Quiz - phone server (close to stop)'

# The room word phones can type after the address, e.g. http://192.168.1.23:8777/JACK (4 letters A-Z, any case works).
$RoomWord = 'JACK'
$UseSingle = [bool]$Single -or ($env:GQ_SINGLE -eq '1')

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
if ($joinUrl) {
  Write-Host "  Phones: $joinUrl   (or scan the QR code in the game)" -ForegroundColor Cyan
  Write-Host "          or type  $($ips[0]):$Port/$RoomWord" -ForegroundColor Cyan
}
else { Write-Host '  No Wi-Fi address found, so phones cannot join. The game still works on this laptop.' }
Write-Host ''
Write-Host '  If Windows asks about the firewall, tick "Private networks" and press Allow,'
Write-Host '  otherwise phones cannot reach the game. Keep this window open while you play.'
Write-Host ''
Start-Process "http://localhost:$Port/"

# Everything the workers share lives in one synchronized hashtable; changes to the inbox and state happen under $S.Lock.
$S = [hashtable]::Synchronized(@{})
$S.Root = $Root
$S.Port = $Port
$S.Word = $RoomWord.ToUpper()
$S.Types = $Types
$S.Utf8 = New-Object System.Text.UTF8Encoding($false)
$S.State = [System.Text.Encoding]::UTF8.GetBytes('{"none":1}')
$S.Ver = '0'
$S.Inbox = New-Object System.Collections.Generic.List[string]
$S.InAids = @{}
$S.Seen = @{}
$S.Lock = New-Object Object
$S.Ips = @($ips)
$S.IpsAt = Get-Date
# read timeouts (ms): the request head, and the body of an /api/* request
if ($UseSingle) { $S.HeadMs = 500 } else { $S.HeadMs = 2000 }
$S.ApiMs = 500

function Send-Response($stream, [int]$code, [byte[]]$body, [string]$type, [hashtable]$extra) {
  $reason = @{200='OK';204='No Content';206='Partial Content';302='Found';400='Bad Request';403='Forbidden';404='Not Found';405='Method Not Allowed';413='Too Large'}[$code]
  $h = "HTTP/1.1 $code $reason`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nConnection: close`r`nAccess-Control-Allow-Origin: *`r`n"
  if ($extra) { foreach ($k in $extra.Keys) { $h += "${k}: $($extra[$k])`r`n" } }
  if (-not ($extra -and $extra.ContainsKey('Cache-Control'))) { $h += "Cache-Control: no-store`r`n" }
  $h += "`r`n"
  $hb = [System.Text.Encoding]::ASCII.GetBytes($h)
  $stream.Write($hb, 0, $hb.Length)
  if ($body.Length -gt 0) { $stream.Write($body, 0, $body.Length) }
}
function Send-Text($stream, [int]$code, [string]$text, [string]$type = 'application/json') {
  $b = (New-Object System.Text.UTF8Encoding($false)).GetBytes($text)
  Send-Response $stream $code $b $type $null
}

function Handle-Client($client, $S) {
  $client.ReceiveTimeout = $S.HeadMs; $client.SendTimeout = 10000; $client.NoDelay = $true
  $stream = $client.GetStream()
  $utf8 = $S.Utf8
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
  $path = $target; $query = ''
  $q = $target.IndexOf('?'); if ($q -ge 0) { $path = $target.Substring(0, $q); $query = $target.Substring($q + 1) }
  # a slow phone gets half a second per read for an /api/* body, then it is dropped (it will retry)
  if ($path.StartsWith('/api/')) { $client.ReceiveTimeout = $S.ApiMs }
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
  $qs = @{}; foreach ($pair in ($query -split '&')) { $e = $pair.IndexOf('='); if ($e -gt 0) { $qs[$pair.Substring(0,$e)] = [Uri]::UnescapeDataString($pair.Substring($e+1)) } }
  $remote = $client.Client.RemoteEndPoint.Address
  $isLocal = [System.Net.IPAddress]::IsLoopback($remote)

  if ($path -eq '/api/info') {
    if (((Get-Date) - $S.IpsAt).TotalSeconds -gt 10) { $S.Ips = @(Get-LanIPs); $S.IpsAt = Get-Date }
    $ipsNow = @($S.Ips); $u = 'null'; $jn = 'null'; $ad = 'null'
    if ($ipsNow.Count -gt 0) { $a = $ipsNow[0] + ':' + $S.Port; $u = '"http://' + $a + '/phone"'; $jn = '"http://' + $a + '/' + $S.Word + '"'; $ad = '"' + $a + '"' }
    $list = ($ipsNow | ForEach-Object { '"' + $_ + '"' }) -join ','
    Send-Text $stream 200 ('{"ok":1,"port":' + $S.Port + ',"ips":[' + $list + '],"url":' + $u + ',"word":"' + $S.Word + '","join":' + $jn + ',"addr":' + $ad + '}'); return
  }
  if ($path -eq '/api/state' -and $method -eq 'POST') {
    if (-not $isLocal) { Send-Text $stream 403 '{"err":"host only"}'; return }
    $nv = [string][DateTime]::Now.Ticks; if ($qs.ContainsKey('v')) { $nv = $qs['v'] }
    $nb = $utf8.GetBytes($bodyText)
    [System.Threading.Monitor]::Enter($S.Lock)
    try { $S.State = $nb; $S.Ver = $nv } finally { [System.Threading.Monitor]::Exit($S.Lock) }
    Send-Text $stream 200 '{"ok":1}'; return
  }
  if ($path -eq '/api/state') {
    $d = ''; if ($qs.ContainsKey('d')) { $d = $qs['d']; if ($d.Length -gt 40) { $d = $d.Substring(0,40) } }
    [System.Threading.Monitor]::Enter($S.Lock)
    try { if ($d) { $S.Seen[$d] = [DateTime]::UtcNow }; $cur = $S.State; $cv = $S.Ver } finally { [System.Threading.Monitor]::Exit($S.Lock) }
    if ($qs.ContainsKey('v') -and $qs['v'] -eq $cv) { Send-Response $stream 204 (New-Object byte[] 0) 'application/json' $null; return }
    Send-Response $stream 200 $cur 'application/json' $null; return
  }
  if ($path -eq '/api/act' -and $method -eq 'POST') {
    if ($bodyText.Length -gt 4000 -or -not $bodyText.Trim().StartsWith('{')) { Send-Text $stream 400 '{"err":"bad"}'; return }
    $obj = $null
    try { $obj = ConvertFrom-Json $bodyText } catch { Send-Text $stream 400 '{"err":"bad json"}'; return }
    $aid = ''; if ($obj -and $obj.aid) { $aid = [string]$obj.aid; if ($aid.Length -gt 60) { $aid = $aid.Substring(0,60) } }
    $dup = $false
    [System.Threading.Monitor]::Enter($S.Lock)
    try {
      if ($aid -and $S.InAids.ContainsKey($aid)) { $dup = $true }
      else {
        if ($aid) { $S.InAids[$aid] = 1 }
        $S.Inbox.Add($bodyText.Trim()); if ($S.Inbox.Count -gt 200) { $S.Inbox.RemoveAt(0) }
      }
    } finally { [System.Threading.Monitor]::Exit($S.Lock) }
    if ($dup) { Send-Text $stream 200 '{"ok":1,"dup":1}'; return }
    Send-Text $stream 200 '{"ok":1}'; return
  }
  if ($path -eq '/api/inbox') {
    if (-not $isLocal) { Send-Text $stream 403 '{"err":"host only"}'; return }
    $now = [DateTime]::UtcNow; $parts = @()
    [System.Threading.Monitor]::Enter($S.Lock)
    try {
      foreach ($k in @($S.Seen.Keys)) { $ago = [int]($now - $S.Seen[$k]).TotalMilliseconds; if ($ago -gt 600000) { $S.Seen.Remove($k) } else { $parts += ('"' + ($k -replace '[^A-Za-z0-9_-]','') + '":' + $ago) } }
      $acts = $S.Inbox -join ','; $S.Inbox.Clear(); $S.InAids.Clear()
    } finally { [System.Threading.Monitor]::Exit($S.Lock) }
    $out = '{"acts":[' + $acts + '],"seen":{' + ($parts -join ',') + '}}'
    Send-Text $stream 200 $out; return
  }
  if ($method -ne 'GET' -and $method -ne 'HEAD') { Send-Text $stream 405 '{}'; return }

  # room word fallback: /JACK (any letter case) or /join open the phone page
  $pw = $path.TrimEnd('/')
  if ($pw -eq '/join' -or $pw -eq ('/' + $S.Word)) { Send-Response $stream 302 (New-Object byte[] 0) 'text/plain' @{ 'Location'='/phone' }; return }

  # static files from the game folder
  $f = $path
  if ($f -eq '/') { $f = '/index.html' } elseif ($f -eq '/phone' -or $f -eq '/phone/') { $f = '/phone.html' }
  $f = [Uri]::UnescapeDataString($f)
  $ext = [System.IO.Path]::GetExtension($f).ToLower()
  $Types = $S.Types
  if (-not $Types.ContainsKey($ext) -or $f.Contains('..') -or $f -match '^/tools/') { Send-Text $stream 404 'not found' 'text/plain'; return }
  $fp = Join-Path $S.Root ($f.TrimStart('/').Replace('/', '\'))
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

# one connection, start to finish (never throws)
function Serve-Client($client, $S) {
  $ErrorActionPreference = 'Stop'
  try { Handle-Client $client $S } catch { } finally { try { $client.GetStream().Flush() } catch { }; try { $client.Close() } catch { } }
}

$pool = $null; $jobs = New-Object System.Collections.ArrayList
if (-not $UseSingle) {
  try {
    # background workers get copies of the functions above; the shared hashtable is passed with each connection
    $iss = [System.Management.Automation.Runspaces.InitialSessionState]::CreateDefault()
    foreach ($fn in @('Get-LanIPs', 'Send-Response', 'Send-Text', 'Handle-Client', 'Serve-Client')) {
      $def = (Get-Item ('function:' + $fn)).Definition
      $iss.Commands.Add((New-Object System.Management.Automation.Runspaces.SessionStateFunctionEntry($fn, $def)))
    }
    $pool = [System.Management.Automation.Runspaces.RunspaceFactory]::CreateRunspacePool(2, 16, $iss, $Host)
    $pool.Open()
  } catch {
    Write-Host '  (Using the simple one-at-a-time server.)'
    $pool = $null; $UseSingle = $true; $S.HeadMs = 500
  }
}

# tidy up finished workers
function Remove-DoneJobs($jobs) {
  for ($j = $jobs.Count - 1; $j -ge 0; $j--) {
    $job = $jobs[$j]
    if ($job.H.IsCompleted) {
      try { [void]$job.P.EndInvoke($job.H) } catch { }
      try { $job.P.Dispose() } catch { }
      $jobs.RemoveAt($j)
    }
  }
}

try {
  while ($true) {
    # wait up to 100 ms for a phone or the laptop to connect
    if (-not $listener.Server.Poll(100000, [System.Net.Sockets.SelectMode]::SelectRead)) {
      if ($jobs.Count -gt 0) { Remove-DoneJobs $jobs }
      continue
    }
    $client = $listener.AcceptTcpClient()
    if ($UseSingle) { Serve-Client $client $S; continue }
    $ps = [System.Management.Automation.PowerShell]::Create()
    $ps.RunspacePool = $pool
    [void]$ps.AddCommand('Serve-Client').AddArgument($client).AddArgument($S)
    $h = $ps.BeginInvoke()
    [void]$jobs.Add(@{ P = $ps; H = $h })
    if ($jobs.Count -gt 8) { Remove-DoneJobs $jobs }
  }
} finally {
  $listener.Stop()
  foreach ($job in $jobs) { try { $job.P.Dispose() } catch { } }
  if ($pool) { try { $pool.Close() } catch { } }
}
