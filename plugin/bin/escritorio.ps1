# Entrada do /escritorio no Windows. Garante um Node 22+ antes de abrir: usa o do computador se servir;
# senão baixa um só para o escritório (em ~/Escritorio/node, sem administrador), confere o sha256
# publicado pelo nodejs.org e usa esse. O comprador não precisa instalar nada.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$MINIMO = 22
$base = if ($env:ESCRITORIO_BASE) { $env:ESCRITORIO_BASE } else { Join-Path $HOME 'Escritorio' }
$pasta = Join-Path $base 'node'

function Get-NodeMaior([string]$exe) {
  try { $v = & $exe -v 2>$null; if ("$v" -match '^v(\d+)\.') { return [int]$Matches[1] } } catch {}
  return 0
}

function Install-NodeLocal {
  Write-Output 'Preparando o escritório neste computador. Só na primeira vez, leva um minuto.'
  $arq = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'win-arm64' } else { 'win-x64' }
  $origem = 'https://nodejs.org/dist/latest-v22.x'
  $c = (Invoke-WebRequest "$origem/SHASUMS256.txt" -UseBasicParsing).Content
  $somas = if ($c -is [byte[]]) { [Text.Encoding]::UTF8.GetString($c) } else { [string]$c }
  $linha = ($somas -split "`n" | Where-Object { $_ -match "node-v[\d.]+-$arq\.zip\s*$" } | Select-Object -First 1)
  if (-not $linha) { throw 'não achei o pacote do Node para este Windows' }
  $hash, $nome = $linha.Trim() -split '\s+'
  $tmp = Join-Path $env:TEMP ("escritorio-" + [guid]::NewGuid())
  New-Item -ItemType Directory -Force $tmp | Out-Null
  try {
    $zip = Join-Path $tmp $nome
    Invoke-WebRequest "$origem/$nome" -OutFile $zip -UseBasicParsing
    if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLower() -ne $hash.ToLower()) { throw 'o download chegou com defeito' }
    $tar = Join-Path $env:SystemRoot 'System32\tar.exe'
    if (Test-Path $tar) { & $tar -xf $zip -C $tmp; if ($LASTEXITCODE -ne 0) { throw 'não consegui abrir o pacote' } }
    else { Expand-Archive $zip $tmp -Force }
    $dentro = Get-ChildItem $tmp -Directory | Where-Object { $_.Name -like 'node-v*' } | Select-Object -First 1
    if (-not $dentro) { throw 'o pacote veio vazio' }
    New-Item -ItemType Directory -Force $base | Out-Null
    if (Test-Path $pasta) { Remove-Item $pasta -Recurse -Force }
    Move-Item $dentro.FullName $pasta
  } finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
}

try {
  $node = (Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1).Source
  if (-not $node -or (Get-NodeMaior $node) -lt $MINIMO) {
    $local = Join-Path $pasta 'node.exe'
    if (-not (Test-Path $local) -or (Get-NodeMaior $local) -lt $MINIMO) { Install-NodeLocal }
    $node = $local
    $env:PATH = "$pasta;$env:PATH"   # o que o escritório abrir por baixo também encontra este Node
  }
} catch {
  $m = "$($_.Exception.Message)"; if ($m.Length -gt 160) { $m = $m.Substring(0, 160) + '...' }
  Write-Output "Não consegui preparar o escritório neste computador ($m). Confira a internet e digite /escritorio de novo."
  exit 1
}

& $node (Join-Path $PSScriptRoot 'abrir.mjs') @args
exit $LASTEXITCODE
