#!/bin/bash

set -euo pipefail

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}🛑 Stopping Analytics Dashboard...${NC}"

stop_port() {
    local PORT=$1
    local PIDS
    PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
    if [[ -n "$PIDS" ]]; then
        echo "$PIDS" | xargs kill -15 2>/dev/null || true
        sleep 1
        # Force kill si toujours en vie
        PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
        [[ -n "$PIDS" ]] && echo "$PIDS" | xargs kill -9 2>/dev/null || true
        echo -e "${GREEN}✅ Port $PORT stopped${NC}"
    else
        echo -e "  Port $PORT was not running"
    fi
}

stop_port 3000
stop_port 4000

# Arrêter les processus restants liés au projet
pkill -15 -f "tsx watch" 2>/dev/null && echo -e "${GREEN}✅ Backend process stopped${NC}" || true
pkill -15 -f "vite"      2>/dev/null && echo -e "${GREEN}✅ Frontend process stopped${NC}" || true

sleep 1

echo ""
echo -e "${GREEN}✅ All services stopped successfully${NC}"