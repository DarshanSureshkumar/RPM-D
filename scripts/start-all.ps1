# Start all RPM DScheduling services in separate PowerShell windows
$root = Split-Path -Parent $PSScriptRoot

Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; node server.mjs"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\apps\admin-panel'; npm run dev -- --port 5174 --strictPort"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\apps\customer-app'; npx expo start --host lan --port 8081"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\apps\expertise-app'; npx expo start --host lan --port 8082"

Write-Host "Started Backend (:8080), Admin Panel (:5174), Customer App (:8081), and Expertise App (:8082)."
