#!/usr/bin/env bash
# ==============================================================================
# SMART ESITH v2.0 - Script de démarrage rapide pour Raspberry Pi 4
# Équivalent de DEMARRER_SMART_ESITH.bat sous Linux / Raspberry Pi OS
# ==============================================================================

# Obtenir le chemin absolu du dossier du projet
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" >/dev/null 2>&1 && pwd )"
BACKEND_DIR="$SCRIPT_DIR/backend"
PORT="${PORT:-5001}"
URL="http://localhost:${PORT}"
LOG_FILE="$BACKEND_DIR/smart_esith.log"

# Analyse des options (--kiosk, --bg / --daemon)
IS_KIOSK=0
IS_BG=0
[ "$KIOSK" = "1" ] && IS_KIOSK=1
[ "$SMART_ESITH_BG" = "1" ] && IS_BG=1

for arg in "$@"; do
    case "$arg" in
        --kiosk) IS_KIOSK=1 ;;
        --bg|--daemon) IS_BG=1 ;;
    esac
done

# Si lancé depuis un Remote Shell (connect.raspberrypi.com / SSH) sans variable graphique,
# passer automatiquement en mode arrière-plan détaché pour survivre à la fermeture du shell.
if [ -n "$SSH_CONNECTION" ] || [ -n "$SSH_CLIENT" ] || [ -n "$SSH_TTY" ] || { [ -z "$DISPLAY" ] && [ -z "$WAYLAND_DISPLAY" ]; }; then
    IS_BG=1
fi

echo "=========================================================="
echo "   🚀 DÉMARRAGE SMART ESITH v2.0 (Raspberry Pi 4)        "
echo "=========================================================="
echo "Dossier projet : $SCRIPT_DIR"
echo "Port           : $PORT"
if [ "$IS_KIOSK" -eq 1 ]; then
    echo "Mode affichage : 📺 Kiosk TV Plein Écran (Hall)"
else
    echo "Mode affichage : 🌐 Fenêtre standard"
fi
if [ "$IS_BG" -eq 1 ]; then
    echo "Exécution      : 🔒 Arrière-plan détaché (Daemon)"
fi
echo "=========================================================="
echo ""

# Détecter automatiquement la session graphique (Wayland / X11) de la TV même depuis un Remote Shell
detect_gui_env() {
    local UID_NUM
    UID_NUM=$(id -u)
    export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/${UID_NUM}}"
    if [ -z "$DBUS_SESSION_BUS_ADDRESS" ] && [ -S "${XDG_RUNTIME_DIR}/bus" ]; then
        export DBUS_SESSION_BUS_ADDRESS="unix:path=${XDG_RUNTIME_DIR}/bus"
    fi

    # Wayland (Raspberry Pi OS Bookworm : wayfire / labwc)
    if [ -z "$WAYLAND_DISPLAY" ] && [ -d "$XDG_RUNTIME_DIR" ]; then
        for sock in "$XDG_RUNTIME_DIR"/wayland-*; do
            if [ -S "$sock" ] && [[ "$sock" != *.lock ]]; then
                export WAYLAND_DISPLAY="$(basename "$sock")"
                break
            fi
        done
    fi

    # X11 (DISPLAY & XAUTHORITY)
    if [ -z "$DISPLAY" ]; then
        for xsock in /tmp/.X11-unix/X*; do
            if [ -S "$xsock" ]; then
                export DISPLAY=":$(basename "$xsock" | sed 's/^X//')"
                break
            fi
        done
    fi
    if [ -z "$DISPLAY" ] && [ -z "$WAYLAND_DISPLAY" ]; then
        export DISPLAY=:0
    fi
    if [ -z "$XAUTHORITY" ]; then
        if [ -f "$HOME/.Xauthority" ]; then
            export XAUTHORITY="$HOME/.Xauthority"
        elif [ -f "/run/user/${UID_NUM}/gdm/Xauthority" ]; then
            export XAUTHORITY="/run/user/${UID_NUM}/gdm/Xauthority"
        fi
    fi
}

# Fonction de détection et lancement du navigateur (détaché du terminal)
launch_browser() {
    detect_gui_env

    local BROWSER_BIN=""
    local BROWSER_TYPE=""

    if command -v chromium-browser >/dev/null 2>&1; then
        BROWSER_BIN="chromium-browser"
        BROWSER_TYPE="chromium"
    elif command -v chromium >/dev/null 2>&1; then
        BROWSER_BIN="chromium"
        BROWSER_TYPE="chromium"
    elif command -v google-chrome >/dev/null 2>&1; then
        BROWSER_BIN="google-chrome"
        BROWSER_TYPE="chromium"
    elif command -v firefox-esr >/dev/null 2>&1; then
        BROWSER_BIN="firefox-esr"
        BROWSER_TYPE="firefox"
    elif command -v firefox >/dev/null 2>&1; then
        BROWSER_BIN="firefox"
        BROWSER_TYPE="firefox"
    elif command -v xdg-open >/dev/null 2>&1; then
        BROWSER_BIN="xdg-open"
        BROWSER_TYPE="xdg"
    fi

    if [ -z "$BROWSER_BIN" ]; then
        echo "⚠️  Aucun navigateur détecté. Ouvrez manuellement $URL"
        return
    fi

    local RUN_PREFIX=""
    if command -v setsid >/dev/null 2>&1; then
        RUN_PREFIX="setsid"
    fi

    if [ "$IS_KIOSK" -eq 1 ]; then
        echo "📺 Démarrage en mode Kiosk plein écran ($BROWSER_BIN)..."

        # 1. Empêcher la mise en veille et l'écran noir sur le téléviseur
        if command -v xset >/dev/null 2>&1; then
            xset s off 2>/dev/null || true
            xset -dpms 2>/dev/null || true
            xset s noblank 2>/dev/null || true
        fi

        # 2. Masquer le pointeur de souris au niveau du système si unclutter est installé
        if command -v unclutter >/dev/null 2>&1; then
            pkill -f unclutter 2>/dev/null || true
            $RUN_PREFIX nohup unclutter -idle 0.1 -root >/dev/null 2>&1 </dev/null &
        fi

        if [ "$BROWSER_TYPE" = "chromium" ]; then
            local KIOSK_PROFILE="/tmp/smart_esith_kiosk_${USER:-pi}"
            # Éviter d'ouvrir un doublon si le mode Kiosk est déjà lancé
            if pgrep -f "user-data-dir=$KIOSK_PROFILE" >/dev/null 2>&1; then
                echo "ℹ️  Le mode Kiosk Chromium est déjà en cours d'exécution."
                return
            fi
            mkdir -p "$KIOSK_PROFILE" 2>/dev/null || true
            # Vider le cache disque pour forcer la prise en compte immédiate des dernières modifications
            rm -rf "$KIOSK_PROFILE/Default/Cache" "$KIOSK_PROFILE/Default/Code Cache" 2>/dev/null || true
            # Nettoyer l'état de crash éventuel après une coupure d'électricité imprévue
            if [ -f "$KIOSK_PROFILE/Default/Preferences" ]; then
                sed -i 's/"exit_type":"Crashed"/"exit_type":"Normal"/' "$KIOSK_PROFILE/Default/Preferences" 2>/dev/null || true
                sed -i 's/"exited_cleanly":false/"exited_cleanly":true/' "$KIOSK_PROFILE/Default/Preferences" 2>/dev/null || true
            fi
            # --password-store=basic & --use-mock-keychain empêchent GNOME Keyring de demander le mot de passe système
            $RUN_PREFIX nohup "$BROWSER_BIN" \
                --kiosk \
                --password-store=basic \
                --use-mock-keychain \
                --noerrdialogs \
                --disable-infobars \
                --no-first-run \
                --no-default-browser-check \
                --disable-sync \
                --disable-component-update \
                --disable-background-networking \
                --disable-session-crashed-bubble \
                --check-for-update-interval=31536000 \
                --disable-cache \
                --disk-cache-size=1 \
                --media-cache-size=1 \
                --disable-pinch \
                --overscroll-history-navigation=0 \
                --hide-scrollbars \
                --disable-features=Translate,MediaRouter \
                --user-data-dir="$KIOSK_PROFILE" \
                "$URL" >/dev/null 2>&1 </dev/null &
        elif [ "$BROWSER_TYPE" = "firefox" ]; then
            $RUN_PREFIX nohup "$BROWSER_BIN" --kiosk "$URL" >/dev/null 2>&1 </dev/null &
        else
            $RUN_PREFIX nohup "$BROWSER_BIN" "$URL" >/dev/null 2>&1 </dev/null &
        fi
    else
        echo "🌐 Démarrage du navigateur ($BROWSER_BIN)..."
        if [ "$BROWSER_TYPE" = "chromium" ]; then
            $RUN_PREFIX nohup "$BROWSER_BIN" \
                --password-store=basic \
                --use-mock-keychain \
                --no-first-run \
                --no-default-browser-check \
                --disable-sync \
                --noerrdialogs \
                --app="$URL" >/dev/null 2>&1 </dev/null &
        else
            $RUN_PREFIX nohup "$BROWSER_BIN" "$URL" >/dev/null 2>&1 </dev/null &
        fi
    fi
}

# 1. Vérification de Python 3
if ! command -v python3 >/dev/null 2>&1; then
    echo "❌ Erreur : Python 3 n'est pas installé !"
    echo "Veuillez exécuter : sudo apt update && sudo apt install -y python3 python3-pip python3-venv"
    echo ""
    read -p "Appuyez sur Entrée pour fermer..."
    exit 1
fi

# 2. Vérifier si le serveur tourne déjà sur le port $PORT
if python3 -c "import socket; s = socket.socket(); s.settimeout(1); s.connect(('127.0.0.1', $PORT)); s.close()" 2>/dev/null; then
    echo "✅ Le serveur Smart ESITH est déjà actif sur $URL !"
    launch_browser
    sleep 2
    exit 0
fi

# 3. Accès au dossier backend
cd "$BACKEND_DIR" || {
    echo "❌ Erreur : Dossier backend introuvable à : $BACKEND_DIR"
    read -p "Appuyez sur Entrée pour fermer..."
    exit 1
}

# 4. Création de l'environnement virtuel (venv) si inexistant
if [ ! -d "venv" ]; then
    echo "📦 Création de l'environnement virtuel (venv)..."
    python3 -m venv venv 2>/dev/null || {
        echo "⚠️ Échec de création du venv avec python3 -m venv."
        echo "Installation de python3-venv requise :"
        echo "  sudo apt update && sudo apt install -y python3-venv python3-pip"
        read -p "Appuyez sur Entrée pour quitter..."
        exit 1
    }
fi

# 5. Activation de l'environnement virtuel
if [ -f "venv/bin/activate" ]; then
    source venv/bin/activate
else
    echo "❌ venv/bin/activate introuvable."
    read -p "Appuyez sur Entrée pour fermer..."
    exit 1
fi

# 6. Vérification rapide des dépendances (optimisée pour la rapidité au boot du Pi)
echo "🔍 Vérification des dépendances Python..."
if ! python -c "import flask, waitress, pandas, sqlalchemy, openpyxl, jwt, PIL" 2>/dev/null; then
    echo "📦 Installation / mise à jour des dépendances depuis requirements.txt..."
    pip install -r requirements.txt --quiet
    if [ $? -ne 0 ]; then
        echo "⚠️ Tentative d'installation directe de Pillow..."
        pip install Pillow openpyxl --quiet || true
    fi
else
    echo "✅ Dépendances Python déjà prêtes."
fi

# Récupération de l'adresse IP locale du Raspberry Pi pour accès réseau
IP_LOCALE=$(hostname -I 2>/dev/null | awk '{print $1}')

echo ""
echo "=========================================================="
echo "✅ SERVEUR PRÊT À DÉMARRER"
echo "🌐 Accès local (sur ce Raspberry Pi) :"
echo "   - Écran Hall (TV) : $URL/"
echo "   - Dashboard       : $URL/dashboard"
if [ -n "$IP_LOCALE" ]; then
    echo ""
    echo "📡 Accès réseau local (depuis PC Scolarité/Admin) :"
    echo "   - Dashboard       : http://${IP_LOCALE}:${PORT}/dashboard"
    echo "   - Écran Hall      : http://${IP_LOCALE}:${PORT}/"
fi
echo "=========================================================="
echo "💡 Pour arrêter le serveur, fermez cette fenêtre ou faites Ctrl+C."
echo ""

# 7. Démarrage en arrière-plan détaché (--bg / Remote Shell / Kiosk) ou premier plan
if [ "$IS_BG" -eq 1 ]; then
    echo "🚀 Lancement du serveur Smart ESITH en arrière-plan (détaché du shell)..."
    if command -v setsid >/dev/null 2>&1; then
        setsid nohup "$BACKEND_DIR/venv/bin/python" app.py >"$LOG_FILE" 2>&1 </dev/null &
    else
        nohup "$BACKEND_DIR/venv/bin/python" app.py >"$LOG_FILE" 2>&1 </dev/null &
    fi
    SERVER_PID=$!

    SERVER_UP=0
    for i in {1..30}; do
        if python3 -c "import socket; s = socket.socket(); s.settimeout(1); s.connect(('127.0.0.1', $PORT)); s.close()" 2>/dev/null; then
            SERVER_UP=1
            break
        fi
        if ! kill -0 "$SERVER_PID" 2>/dev/null; then
            echo "❌ Le serveur s'est arrêté de façon inattendue. Dernières lignes de $LOG_FILE :"
            tail -n 20 "$LOG_FILE" 2>/dev/null || true
            exit 1
        fi
        sleep 1
    done

    if [ "$SERVER_UP" -eq 1 ]; then
        echo "✅ Serveur actif (PID $SERVER_PID) sur $URL"
        launch_browser
        sleep 1
        echo ""
        echo "=========================================================="
        echo "🎉 SMART ESITH DÉMARRÉ EN ARRIÈRE-PLAN !"
        echo "📄 Logs serveur : $LOG_FILE"
        echo "🛑 Pour arrêter : bash arreter_smart_esith.sh"
        echo "💡 Vous pouvez fermer ce Remote Shell sans interrompre l'écran !"
        echo "=========================================================="
        exit 0
    else
        echo "⚠️  Le serveur met du temps à répondre. Vérifiez : $LOG_FILE"
        exit 1
    fi
else
    # Ouverture automatique du navigateur dès que le serveur écoute
    (
        for i in {1..30}; do
            if python3 -c "import socket; s = socket.socket(); s.settimeout(1); s.connect(('127.0.0.1', $PORT)); s.close()" 2>/dev/null; then
                break
            fi
            sleep 1
        done
        launch_browser
    ) &

    # 8. Exécution de l'application Smart ESITH (Waitress en production)
    python app.py
    EXIT_CODE=$?
    if [ $EXIT_CODE -ne 0 ]; then
        echo ""
        echo "❌ Le serveur s'est arrêté avec une erreur (code $EXIT_CODE)."
        read -p "Appuyez sur Entrée pour fermer..."
    fi
fi
