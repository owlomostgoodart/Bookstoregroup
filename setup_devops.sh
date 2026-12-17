#!/usr/bin/env bash
set -euo pipefail

echo "=== Initializing Bookstoregroup Infrastructure & DevOps (SEC-7) ==="

# 1. Create standardized Git repository directory structure
mkdir -p \
  .github/workflows \
  app/api \
  app/models \
  app/services \
  db/migrations \
  db/seeds \
  scripts \
  tests

# Create .gitignore and .dockerignore
cat << 'EOF' > .gitignore
__pycache__/
*.py[cod]
.venv/
venv/
.env
.env.*
!.env.example
*.db
*.sqlite3
backups/
.coverage
htmlcov/
.pytest_cache/
.ruff_cache/
bandit-report.json
EOF

cat << 'EOF' > .dockerignore
.git
.github
.venv
venv
__pycache__
tests
backups
*.md
.env
EOF

# Create environment template
cat << 'EOF' > .env.example
POSTGRES_USER=bookstore_admin
POSTGRES_PASSWORD=change_me_in_production
POSTGRES_DB=bookstore
POSTGRES_HOST=db
POSTGRES_PORT=5432
DATABASE_URL=postgresql://bookstore_admin:change_me_in_production@db:5432/bookstore
APP_ENV=development
EOF

# 2. Configure Dockerfile (Multi-stage, non-root user for SEC-7 hardening)
cat << 'EOF' > Dockerfile
FROM python:3.11-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install system dependencies for psycopg2 / PostgreSQL client
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq-dev gcc curl \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY . .

# Create non-root user for container security
RUN adduser --disabled-password --gecos "" appuser && chown -R appuser:appuser /app
USER appuser

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://localhost:8000/health || exit 1

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
EOF

# 3. Configure Docker Compose with PostgreSQL 16 & Healthchecks
cat << 'EOF' > docker-compose.yml
services:
  db:
    image: postgres:16-alpine
    container_name: bookstore_postgres
    restart: unless-stopped
    env_file:
      - .env.example
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./db/migrations:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 5

  api:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: bookstore_api
    restart: unless-stopped
    env_file:
      - .env.example
    ports:
      - "8000:8000"
    depends_on:
      db:
        condition: service_healthy
    volumes:
      - ./app:/app/app

volumes:
  postgres_data:
EOF

# 4. Create baseline requirements & static analysis config (pyproject.toml)
cat << 'EOF' > requirements.txt
fastapi>=0.115.0
uvicorn[standard]>=0.30.0
psycopg[binary]>=3.2.0
pydantic[email]>=2.9.0
pytest>=8.3.0
httpx>=0.27.0
ruff>=0.6.0
bandit>=1.7.9
pip-audit>=2.7.3
EOF

cat << 'EOF' > pyproject.toml
[tool.ruff]
line-length = 100
target-version = "py311"
exclude = [".venv", "venv", "db/migrations"]

[tool.ruff.lint]
select = ["E", "F", "W", "I", "S", "B", "UP"]
ignore = ["S101"] # Allow assert in pytest

[tool.bandit]
exclude_dirs = ["tests", ".venv", "venv"]
skips = ["B101"]
EOF

# 5. Create minimal healthcheck FastAPI entrypoint if none exists
if [ ! -f app/main.py ]; then
cat << 'EOF' > app/main.py
import os
import psycopg
from fastapi import FastAPI, HTTPException

app = FastAPI(title="Bookstoregroup API")

@app.get("/health")
def health_check():
    db_url = os.getenv("DATABASE_URL")
    try:
        with psycopg.connect(db_url, connect_timeout=3) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1;")
        return {"status": "healthy", "database": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {exc}")
EOF
fi

# 6. Configure GitHub Actions CI/CD & SEC-7 Static Analysis Pipeline
cat << 'EOF' > .github/workflows/ci-cd-sec7.yml
name: CI/CD & SEC-7 Static Analysis

on:
  push:
    branches: [main, "task-*", "[0-9]*"]
  pull_request:
    branches: [main]

permissions:
  contents: read
  security-events: write

jobs:
  static-analysis-sec7:
    name: SEC-7 Linting, SAST & Dependency Audit
    runs-on: ubuntu-latest
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Python 3.11
        uses: actions/setup-python@v5
        with:
          python-version: "3.11"
          cache: "pip"

      - name: Install dependencies
        run: |
          python -m pip install --upgrade pip
          pip install -r requirements.txt

      - name: Lint & Security Rules Check (Ruff)
        run: ruff check .

      - name: Static Application Security Testing (Bandit SEC-7)
        run: bandit -c pyproject.toml -r app/ scripts/ -f json -o bandit-report.json || bandit -c pyproject.toml -r app/ scripts/

      - name: Dependency Vulnerability Scan (pip-audit)
        run: pip-audit -r requirements.txt

      - name: Upload SEC-7 Security Report
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: sec7-bandit-report
          path: bandit-report.json

  integration-test:
    name: PostgreSQL Integration & API Tests
    runs-on: ubuntu-latest
    needs: static-analysis-sec7
    services:
      postgres:
        image: postgres:16-alpine
        env:
          POSTGRES_USER: bookstore_admin
          POSTGRES_PASSWORD: test_password
          POSTGRES_DB: bookstore_test
        ports:
          - 5432:5432
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Set up Python 3.11
        uses: actions/setup-python@v5
        with:
          python-version: "3.11"
          cache: "pip"

      - name: Install dependencies
        run: pip install -r requirements.txt

      - name: Apply SQL Migrations
        env:
          PGPASSWORD: test_password
        run: |
          sudo apt-get update && sudo apt-get install -y postgresql-client
          for file in db/migrations/*.sql; do
            [ -e "$file" ] && psql -h localhost -U bookstore_admin -d bookstore_test -f "$file"
          done

      - name: Run Pytest Suite
        env:
          DATABASE_URL: postgresql://bookstore_admin:test_password@localhost:5432/bookstore_test
        run: pytest -v

  docker-build-verify:
    name: Build & Verify Container Image
    runs-on: ubuntu-latest
    needs: integration-test
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Build Docker Image
        run: docker build -t bookstoregroup-api:${{ github.sha }} .
EOF

# 7. Configure Git branch conventions & local commit hooks
git init -b main >/dev/null 2>&1 || true
cat << 'EOF' > .git/hooks/pre-commit
#!/usr/bin/env bash
set -e
echo "Running pre-commit Ruff & Bandit SEC-7 checks..."
ruff check .
bandit -c pyproject.toml -r app/ -q
EOF
chmod +x .git/hooks/pre-commit

echo "=== Setup Complete! ==="
echo "Next steps:"
echo "  1. Copy .env.example to .env and update credentials."
echo "  2. Run 'docker compose up --build -d' to start PostgreSQL and the API."
echo "  3. Commit and push to trigger the GitHub Actions SEC-7 CI/CD workflow."
