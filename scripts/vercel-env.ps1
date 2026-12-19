# Envia as variáveis do .env.local para o projeto do Vercel (ambiente Production).
# Uso, na pasta do projeto:  powershell -ExecutionPolicy Bypass -File scripts\vercel-env.ps1

# Não usar 'Stop': a CLI do Vercel escreve avisos no stderr, e o PowerShell 5.1
# trataria isso como erro fatal. O resultado é checado por $LASTEXITCODE.
$ErrorActionPreference = 'Continue'
$npx = 'C:\Program Files\nodejs\npx.cmd'
$envFile = Join-Path $PSScriptRoot '..\.env.local'

if (-not (Test-Path $envFile)) { Write-Host 'Arquivo .env.local não encontrado.' -ForegroundColor Red; exit 1 }

$vars = [ordered]@{}
foreach ($line in Get-Content $envFile -Encoding UTF8) {
  if ($line -match '^\s*([A-Z0-9_]+)\s*=\s*(.*)$') {
    $name = $Matches[1]
    $value = $Matches[2].Trim().Trim('"')
    if ($name -eq 'VERCEL_OIDC_TOKEN') { continue }   # o Vercel gera sozinho
    $vars[$name] = $value
  }
}

# Recusa valores de exemplo ainda não trocados.
$pending = @($vars.Keys | Where-Object {
  $v = $vars[$_]
  -not $v -or $v -like 'COLE-*' -or $v -like '*SEU-PROJETO*' -or $v -like '*voce@exemplo.com*'
})
if ($pending.Count) {
  Write-Host 'Preencha estas variáveis no .env.local antes de rodar:' -ForegroundColor Yellow
  $pending | ForEach-Object { Write-Host "  - $_" }
  exit 1
}

foreach ($name in $vars.Keys) {
  $kind = if ($name -like 'NEXT_PUBLIC_*' -or $name -eq 'VAPID_SUBJECT') { '--no-sensitive' } else { '--sensitive' }
  Write-Host "Enviando $name ..." -NoNewline
  $out = & cmd /c "`"$npx`" --yes vercel@latest env add $name --environment production --value `"$($vars[$name])`" $kind --force --yes 2>&1"
  if ($LASTEXITCODE -eq 0) {
    Write-Host ' ok' -ForegroundColor Green
  } else {
    Write-Host ' FALHOU' -ForegroundColor Red
    $out | Select-Object -Last 5 | ForEach-Object { Write-Host "    $_" }
  }
}

Write-Host ''
Write-Host 'Pronto. Variáveis cadastradas no Vercel (Production).' -ForegroundColor Green
