# Troubleshooting

## Logs

Structured logs persist to the `LogEntry` table inside the application database:
`%APPDATA%/Delicious Restaurant/app.db` (override in tests via `APP_DATA_DIR`).
Entries are timestamped, severity-tagged (DEBUG..FATAL) and never contain secrets -
values under keys matching password/token/secret/credential/apiKey are redacted.

Read recent entries:

```powershell
npx prisma studio
```

## Common issues

### Application reports "database is not responding"

The health indicator shows failure when `SELECT 1` cannot run against `app.db`.
Check that the file exists, is writable, and is not locked by another process.
Delete `app.db` to force re-initialization on next launch (first-run data only;
once business phases land, prefer backups).

### "Delicious Restaurant is already running."

Single-instance lock detected another copy. Close the existing window or kill
`electron.exe` from Task Manager.

### npm install fails downloading Electron (`ECONNRESET`)

```powershell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm install --ignore-scripts
Invoke-WebRequest -Uri "https://npmmirror.com/mirrors/electron/<version>/electron-v<version>-win32-x64.zip" -OutFile $env:TEMP\electron.zip
Expand-Archive $env:TEMP\electron.zip node_modules\electron\dist -Force
Set-Content node_modules\electron\path.txt "electron.exe" -NoNewline
```

### Prisma engines fail to download

```powershell
Remove-Item Env:PRISMA_ENGINES_MIRROR -ErrorAction SilentlyContinue
$env:PRISMA_ENGINES_CHECKSUM_IGNORE_MISSING="1"
node node_modules\@prisma\client\scripts\postinstall.js
npx prisma generate
```

### PowerShell wrote BOM into JSON/config files

PS 5.1 `-Encoding UTF8` emits BOMs that break strict parsers. Normalize:

```powershell
$t=[IO.File]::ReadAllText("<file>");[IO.File]::WriteAllText("<file>",$t.TrimStart([char]0xFEFF),(New-Object System.Text.UTF8Encoding($false)))
```

## Receipt printing (003-pos-ui-redesign)

- Default behavior opens the system print dialog per receipt copy. "Print Both
  Copies" submits the CASHIER COPY job first, then the CUSTOMER COPY, waiting
  for each job before starting the next.
- If a printer is offline or a job fails, an error appears on the receipt
  preview and the sale is unaffected (it is already recorded). Retry or use
  Close/Skip.
- To print silently to the default printer, pass `silent: true` in the
  `receipt:print` IPC payload (a settings toggle can be added later).
- Print jobs render self-contained 72 mm-wide HTML documents; if margins look
  wrong, set printer driver margins to "None/minimal".
