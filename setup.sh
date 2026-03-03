#!/bin/bash

set -euo pipefail

# ─────────────────────────────────────────
# Colors
# ─────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

log_info()    { echo -e "${BLUE}ℹ️  $1${NC}"; }
log_success() { echo -e "${GREEN}✅ $1${NC}"; }
log_warning() { echo -e "${YELLOW}⚠️  $1${NC}"; }
log_error()   { echo -e "${RED}❌ $1${NC}"; exit 1; }

echo -e "${BLUE}"
echo "╔══════════════════════════════════════════╗"
echo "║    Analytics Dashboard — Setup Script    ║"
echo "╚══════════════════════════════════════════╝"
echo -e "${NC}"

# ─────────────────────────────────────────
# 1. Vérification Node.js
# ─────────────────────────────────────────
log_info "Checking Node.js..."
if ! command -v node &> /dev/null; then
    log_error "Node.js is not installed. Please install Node.js 20+ first."
fi

NODE_VERSION=$(node -v | cut -d'v' -f2)
NODE_MAJOR="${NODE_VERSION%%.*}"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
    log_error "Node.js 20+ required. Current: v$NODE_VERSION"
fi
log_success "Node.js v$NODE_VERSION detected"

# ─────────────────────────────────────────
# 2. Vérification PostgreSQL
# ─────────────────────────────────────────
log_info "Checking PostgreSQL..."
if ! command -v psql &> /dev/null; then
    log_error "PostgreSQL is not installed. Please install PostgreSQL 16+ first."
fi
log_success "PostgreSQL detected"

# ─────────────────────────────────────────
# 3. Variables d'environnement
# ─────────────────────────────────────────
log_info "Setting up environment variables..."
if [ ! -f .env ]; then
    if [ ! -f .env.example ]; then
        log_error ".env.example not found. Cannot create .env file."
    fi
    cp .env.example .env
    log_success "Created .env from .env.example"
    log_warning "Please review and update .env before continuing."
else
    log_success ".env already exists — skipping"
fi

# Charger les variables d'environnement
set -a
source .env
set +a

# ─────────────────────────────────────────
# 4. Base de données PostgreSQL
# ─────────────────────────────────────────
log_info "Setting up PostgreSQL database..."

DB_USER="${POSTGRES_USER:-analytics_user}"
DB_PASS="${POSTGRES_PASSWORD:-analytics_password}"
DB_NAME="${POSTGRES_DB:-analytics_db}"

# Créer l'utilisateur s'il n'existe pas
psql -U postgres -tc "SELECT 1 FROM pg_user WHERE usename = '$DB_USER'" | grep -q 1 || \
    psql -U postgres -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASS';" 2>/dev/null || true

# Créer la base de données si elle n'existe pas
psql -U postgres -tc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" | grep -q 1 || \
    psql -U postgres -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;" 2>/dev/null || true

psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;" 2>/dev/null || true

log_success "Database '$DB_NAME' ready"

# ─────────────────────────────────────────
# 5. Backend
# ─────────────────────────────────────────
log_info "Setting up backend..."
cd backend

log_info "Installing backend dependencies..."
npm ci --prefer-offline 2>/dev/null || npm install

log_info "Generating Prisma client..."
npx prisma generate

log_info "Running database migrations..."
npx prisma migrate deploy 2>/dev/null || npx prisma migrate dev --name init --skip-seed

log_info "Seeding database with 10,000 records..."
npm run db:seed

cd ..
log_success "Backend ready"

# ─────────────────────────────────────────
# 6. Frontend
# ─────────────────────────────────────────
log_info "Setting up frontend..."
cd frontend

log_info "Installing frontend dependencies..."
npm ci --prefer-offline 2>/dev/null || npm install

log_info "Building frontend..."
npm run build

cd ..
log_success "Frontend ready"

# ─────────────────────────────────────────
# 7. Vérification finale
# ─────────────────────────────────────────
log_info "Running health check..."
sleep 1
if curl -sf http://localhost:4000/health > /dev/null 2>&1; then
    log_success "API is healthy"
else
    log_warning "API not running yet — will be available after ./start.sh"
fi

echo ""
echo -e "${GREEN}"
echo "╔══════════════════════════════════════════╗"
echo "║       ✅ SETUP COMPLETED SUCCESSFULLY    ║"
echo "╚══════════════════════════════════════════╝"
echo -e "${NC}"
echo -e "  📊 Start : ${BLUE}./start.sh${NC}"
echo -e "  🌐 URL   : ${BLUE}http://localhost:3000${NC}"
echo -e "  🔑 Email : ${BLUE}demo@analytics.io${NC}"
echo -e "  🔑 Pass  : ${BLUE}demo1234${NC}"
echo -e "  🛑 Stop  : ${BLUE}./stop.sh${NC}"
echo ""