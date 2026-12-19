# Production Deployment Guide

## 1. Pre-Deployment Checklist
- Set `APP_ENV=production` in backend environment variables (disables `seed_dev.py` and dev email preview notes).
- Generate a strong 64-byte `JWT_SECRET_KEY` and store in your platform's secret manager (never commit `.env`).
- Restrict `CORS_ORIGINS` and `FRONTEND_URL` to your exact HTTPS domain.
- Use a dedicated least-privilege MySQL application user (`SELECT, INSERT, UPDATE, DELETE` on `` `Attendance Tracking`.* ``).
- Mount persistent storage for `/app/uploads` so supporting leave documents survive container restarts.

## 2. Docker Compose Production Start
```bash
docker compose up -d --build
```
- `frontend/nginx.conf` proxies `/api/*` directly to `backend:8000` over the internal Docker network, avoiding hardcoded localhost URLs.
- Backend entrypoint automatically runs `alembic upgrade head` before starting `uvicorn` with 2 workers.

## 3. MySQL Backup & Recovery
- **Daily Logical Backup:**
  ```bash
  mysqldump -u backup_user -p --single-transaction --routines --triggers "Attendance Tracking" > backup_$(date +%F).sql
  ```
- **Restore:**
  ```bash
  mysql -u admin_user -p "Attendance Tracking" < backup_YYYY-MM-DD.sql
  ```

## 4. HTTPS Configuration
Terminate TLS at your cloud load balancer or reverse proxy (Nginx / Caddy / Cloudflare) forwarding `X-Forwarded-Proto https` and enforcing HSTS.
