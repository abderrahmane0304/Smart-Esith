#!/usr/bin/env bash
# ==============================================================================
# SMART ESITH v2.0 - Démarrage rapide en mode Kiosk TV (Raspberry Pi 4)
# ==============================================================================

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
UID_NUM=$(id -u)
RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/${UID_NUM}}"

# Au démarrage de la Raspberry Pi, attendre brièvement que la session graphique (Wayland/X11) soit prête
for i in {1..15}; do
    if [ -n "$DISPLAY" ] || [ -n "$WAYLAND_DISPLAY" ] || ls "$RUNTIME_DIR"/wayland-* >/dev/null 2>&1 || ls /tmp/.X11-unix/X* >/dev/null 2>&1; then
        break
    fi
    sleep 1
done

exec "$SCRIPT_DIR/demarrer_smart_esith.sh" --kiosk --bg "$@"

