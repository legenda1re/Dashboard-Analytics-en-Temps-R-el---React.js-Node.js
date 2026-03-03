#!/bin/bash

set -euo pipefail

# ─────────────────────────────────────────
# Colors
# ─────────────────────────────────────────
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

BACKEND_PID=""
FRONTEND_PID=""

# ─────────────────────────────────────────
# Cleanup propre à l'arrêt
# ─────────────────────────────────────────
cleanup() {
    echo ""
    echo -e "${YELLOW}🛑 Shutting down services...${NC}"
    [[ -n "$BACKEND_PID" ]]  && kill "$BACKEND_PID"  2>/dev/null || true
    [[ -n "$FRONTEND_PID" ]] && kill "$FRONTEND_PID" 2>/dev/null || true
    wait 2>/dev/null || true
    echo -e "${GREEN}✅ All services stopped cleanly${NC}"
    exit 0
}

trap cleanup SIGINT SIGTERM

# ─────────────────────────────────────────
# Vérifier que les dépendances sont installées
# ─────────────────────────────────────────
if [ ! -d "backend/node_modules" ]; then
    echo -e "${RED}❌ Backend dependencies missing. Run ./setup.sh first.${NC}"
    exit 1
fi

if [ ! -d "frontend/node_modules" ]; then
    echo -e "${RED}❌ Frontend dependencies missing. Run ./setup.sh first.${NC}"
    exit 1
fi

echo -e "${BLUE}"
echo "╔══════════════════════════════════════════╗"
echo "║    Analytics Dashboard — Starting Up     ║"
echo "╚══════════════════════════════════════════╝"
echo -e "${NC}"

# ─────────────────────────────────────────
# Démarrer le backend
# ─────────────────────────────────────────
echo -e "${BLUE}🔧 Starting backend...${NC}"
cd backend
npm run dev &
BACKEND_PID=$!
cd ..

# ─────────────────────────────────────────
# Attendre que le backend soit prêt
# ─────────────────────────────────────────
echo -e "${YELLOW}⏳ Waiting for backend to be ready...${NC}"
MAX_WAIT=30
WAITED=0
until curl -sf http://localhost:4000/health > /dev/null 2>&1; do
    if [[ $WAITED -ge $MAX_WAIT ]]; then
        echo -e "${RED}❌ Backend did not start within ${MAX_WAIT}s${NC}"
        cleanup
    fi
    sleep 1
    WAITED=$((WAITED + 1))
done
echo -e "${GREEN}✅ Backend ready (${WAITED}s)${NC}"

# ─────────────────────────────────────────
# Démarrer le frontend
# ─────────────────────────────────────────
echo -e "${BLUE}🎨 Starting frontend...${NC}"
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo -e "${GREEN}"
echo "╔══════════════════════════════════════════╗"
echo "║        ✅ ALL SERVICES RUNNING           ║"
echo "╚══════════════════════════════════════════╝"
echo -e "${NC}"
echo -e "  📊 Frontend  : ${BLUE}http://localhost:3000${NC}"
echo -e "  🔧 Backend   : ${BLUE}http://localhost:4000${NC}"
echo -e "  📡 WebSocket : ${BLUE}ws://localhost:4000${NC}"
echo ""
echo -e "  Press ${RED}Ctrl+C${NC} to stop all services"
echo ""

# Attendre les deux processus
wait $BACKEND_PID $FRONTEND_PID