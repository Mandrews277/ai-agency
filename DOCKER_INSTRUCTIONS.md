# Docker Setup: FastAPI + React Web UI

This guide explains how to extend your existing Docker setup to run the new web dashboard alongside the Discord bot worker.

---

## 1. Update `requirements.txt`

Add `fastapi`, `uvicorn`, and `psycopg2-binary` to `/app/requirements.txt`:

```
discord.py==2.3.2
psycopg2-binary==2.9.9
fastapi==0.115.5
uvicorn[standard]==0.32.0
```

---

## 2. Update `Dockerfile`

The existing Dockerfile only runs `manager.py`. You need a second image (or a modified one) that can also serve the API and the built React frontend.

The cleanest approach is to keep the **Discord bot** as-is and add a **new separate service** using a lightweight image.

Create a new file `/app/Dockerfile.api`:

```dockerfile
FROM python:3.11-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY api.py .

EXPOSE 8000
CMD ["uvicorn", "api:app", "--host", "0.0.0.0", "--port", "8000"]
```

For the React frontend, build it first on your host machine:

```bash
cd web-ui
npm install
npm run build
```

This produces a `web-ui/dist/` folder. Serve it with a minimal nginx image (see `docker-compose.yml` below) — no Node.js needed in production.

---

## 3. Update `docker-compose.yml`

Add two new services — `api` and `web-ui` — alongside your existing `worker` service:

```yaml
version: "3.9"

services:
  # ── existing Discord bot ──────────────────────────────────────────────────
  worker:
    build:
      context: .
      dockerfile: Dockerfile
    restart: unless-stopped
    volumes:
      - workspace:/workspace
    environment:
      - DATABASE_URL=${DATABASE_URL}
      - DISCORD_BOT_TOKEN=${DISCORD_BOT_TOKEN}
      - GITHUB_TOKEN=${GITHUB_TOKEN}
    depends_on:
      - db

  # ── FastAPI backend ───────────────────────────────────────────────────────
  api:
    build:
      context: .
      dockerfile: Dockerfile.api
    restart: unless-stopped
    ports:
      - "8000:8000"          # accessible at http://<host-ip>:8000
    environment:
      - DATABASE_URL=${DATABASE_URL}
    depends_on:
      - db

  # ── React frontend (pre-built static files via nginx) ────────────────────
  web-ui:
    image: nginx:alpine
    restart: unless-stopped
    ports:
      - "5173:80"            # accessible at http://<host-ip>:5173
    volumes:
      - ./web-ui/dist:/usr/share/nginx/html:ro
      - ./nginx.conf:/etc/nginx/conf.d/default.conf:ro

  # ── PostgreSQL (add only if you don't already have this) ─────────────────
  # db:
  #   image: postgres:16-alpine
  #   restart: unless-stopped
  #   environment:
  #     - POSTGRES_USER=agency
  #     - POSTGRES_PASSWORD=secret
  #     - POSTGRES_DB=agency
  #   volumes:
  #     - pgdata:/var/lib/postgresql/data

volumes:
  workspace:
  # pgdata:
```

---

## 4. Create `nginx.conf`

Create `/app/nginx.conf` so nginx proxies `/tasks` API calls to the FastAPI container:

```nginx
server {
    listen 80;

    # Proxy API requests to the FastAPI service
    location /tasks {
        proxy_pass         http://api:8000;
        proxy_set_header   Host $host;
        proxy_set_header   X-Real-IP $remote_addr;
    }

    # Serve the React SPA for everything else
    location / {
        root   /usr/share/nginx/html;
        index  index.html;
        try_files $uri $uri/ /index.html;
    }
}
```

---

## 5. Build & Start

On your **host machine**, from the `/app` directory:

```bash
# 1. Build the React frontend
cd web-ui && npm install && npm run build && cd ..

# 2. Bring everything up
docker compose up -d --build
```

---

## 6. Access the UI

| Service      | URL                            |
|--------------|-------------------------------|
| Web dashboard | `http://<host-ip>:5173`       |
| FastAPI docs  | `http://<host-ip>:8000/docs`  |
| FastAPI raw   | `http://<host-ip>:8000/tasks` |

Replace `<host-ip>` with your machine's local network IP (e.g. `192.168.1.50`).

---

## Environment Variables

Make sure your `.env` file (or `docker-compose.yml` environment section) contains:

```
DATABASE_URL=postgresql://user:password@db:5432/agency
DISCORD_BOT_TOKEN=...
GITHUB_TOKEN=...
```

The `DATABASE_URL` must use the **service name** (`db`) as the host when running inside Docker Compose, not `localhost`.
