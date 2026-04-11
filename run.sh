#!/usr/bin/env bash
# Python Interview Trainer — точка запуска
set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"
VENV_DIR="$PROJECT_DIR/.venv"
PORT=8008
URL="http://127.0.0.1:$PORT"

cd "$PROJECT_DIR"

# ─── Цвета ────────────────────────────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
RESET='\033[0m'

echo -e "${CYAN}"
echo "  ╔══════════════════════════════════════╗"
echo "  ║      Python Interview Trainer        ║"
echo "  ╚══════════════════════════════════════╝"
echo -e "${RESET}"

# ─── Проверка Python ──────────────────────────────────────────────────────────
if ! command -v python3 &>/dev/null; then
    echo "❌  python3 не найден. Установи Python 3.11+ через https://python.org"
    exit 1
fi

PY_VERSION=$(python3 -c "import sys; print(f'{sys.version_info.major}.{sys.version_info.minor}')")
echo -e "🐍  Python $PY_VERSION обнаружен"

# ─── Виртуальное окружение ────────────────────────────────────────────────────
if [ ! -d "$VENV_DIR" ]; then
    echo -e "${YELLOW}📦  Создаю виртуальное окружение (.venv)...${RESET}"
    python3 -m venv "$VENV_DIR"
fi

# shellcheck source=/dev/null
source "$VENV_DIR/bin/activate"

# ─── Зависимости ─────────────────────────────────────────────────────────────
# Проверяем, установлен ли fastapi (маркер того, что pip install уже запускался)
if ! python3 -c "import fastapi" &>/dev/null; then
    echo -e "${YELLOW}📦  Устанавливаю зависимости (requirements.txt)...${RESET}"
    pip install -q --upgrade pip
    pip install -q -r requirements.txt
    echo -e "${GREEN}✅  Зависимости установлены${RESET}"
else
    echo -e "✅  Зависимости уже установлены"
fi

# ─── Порт занят? ─────────────────────────────────────────────────────────────
if lsof -ti:"$PORT" &>/dev/null; then
    echo -e "${YELLOW}⚠️   Порт $PORT уже занят — убиваю старый процесс...${RESET}"
    kill "$(lsof -ti:"$PORT")" 2>/dev/null || true
    sleep 1
fi

# ─── Открыть браузер через 1.5 сек ───────────────────────────────────────────
(sleep 1.5 && open "$URL") &

# ─── Запуск сервера ───────────────────────────────────────────────────────────
echo -e ""
echo -e "${GREEN}🚀  Запускаю сервер на ${URL}${RESET}"
echo -e "    Нажми Ctrl+C для остановки"
echo -e ""

python3 -m web
