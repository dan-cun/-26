---
description: ensure port 5173 is reserved for the main app
---

# 5173 端口主程序专用

1. 主程序只能使用 `http://127.0.0.1:5173` 或 `http://localhost:5173`。

2. `vite.config.ts` 必须固定：
   - `server.host = '127.0.0.1'`
   - `server.port = 5173`
   - `server.strictPort = true`

3. 启动程序前，检查是否有其它 Vite 漂移端口：

```powershell
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 5174,5175,5176,5177,5178,5179 } | Select-Object LocalAddress,LocalPort,OwningProcess
```

4. 如果确认这些端口是旧的 Vite/Node 开发服务，停止对应进程：

```powershell
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -in 5174,5175,5176,5177,5178,5179 } | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

5. 检查 `5173` 是否空闲或由当前主程序占用：

```powershell
Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -eq 5173 } | Select-Object LocalAddress,LocalPort,OwningProcess
```

6. 启动主程序：

```powershell
npm run client:dev
```

7. 打开主程序：

```text
http://127.0.0.1:5173
```
