#!/usr/bin/env bash
# Installe RIP2 sur un Raspberry Pi (nginx) et crée la commande « rip2-update ».
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/ClementDev-81140/RIP2.git}"
BRANCH="${BRANCH:-main}"
PORT="${PORT:-8080}"
SRC="${SRC:-/opt/rip2}"
NGINX_DIR="${NGINX_DIR:-/etc/nginx}"
BIN_DIR="${BIN_DIR:-/usr/local/bin}"

if [ "${ALLOW_NON_ROOT:-0}" != 1 ] && [ "$(id -u)" -ne 0 ]; then
  echo "Lance ce script avec sudo." >&2; exit 1
fi

apt-get update
apt-get install -y nginx git

if [ -d "$SRC/.git" ]; then
  git -C "$SRC" remote set-url origin "$REPO_URL"
  git -C "$SRC" fetch --depth 1 origin "$BRANCH"
  git -C "$SRC" reset --hard FETCH_HEAD
else
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$SRC"
fi

if [ ! -f "$SRC/dist/index.html" ]; then
  echo "dist/index.html est absent : fusionne d'abord l'étape 1 dans $BRANCH." >&2; exit 1
fi

cat > "$NGINX_DIR/sites-available/rip2" <<NGINX
server {
    listen $PORT;
    listen [::]:$PORT;
    server_name _;
    root $SRC/dist;
    index index.html;
    add_header Cache-Control "no-cache";
    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
    location / { try_files \$uri \$uri/ =404; }
}
NGINX
ln -sf "$NGINX_DIR/sites-available/rip2" "$NGINX_DIR/sites-enabled/rip2"
nginx -t
systemctl enable --now nginx
systemctl reload nginx

cat > "$BIN_DIR/rip2-update" <<UPDATE
#!/usr/bin/env bash
set -euo pipefail
git -C "$SRC" fetch --depth 1 origin "$BRANCH"
git -C "$SRC" reset --hard FETCH_HEAD
echo "RIP2 à jour : \$(git -C "$SRC" log -1 --format='%h %s')"
UPDATE
chmod +x "$BIN_DIR/rip2-update"

IP="$(hostname -I 2>/dev/null | awk '{print $1}' || true)"
echo "Terminé. Ouvre http://${IP:-ADRESSE-DU-PI}:$PORT"
