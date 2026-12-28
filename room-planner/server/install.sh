#!/usr/bin/env bash
# Installs or updates Malakam on a Linux VPS, beside other sites. Run as root:  bash server/install.sh
# It only touches: /opt/malakam, /var/lib/malakam, /var/backups/malakam, /etc/malakam.env and its own systemd units.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run this as root (sudo)."; exit 1; }
SRC=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd); APP=/opt/malakam; DATA=/var/lib/malakam; ENVF=/etc/malakam.env; NODE_V=v22.12.0
[ -f "$SRC/index.html" ] || { echo "index.html is missing, unpack the zip again."; exit 1; }
# its own user, not "malakam": a hosting panel may give that name to the website
id malakam-app >/dev/null 2>&1 || useradd --system --user-group --home-dir "$DATA" --shell /usr/sbin/nologin malakam-app
install -d -m 755 "$APP"; install -d -m 700 "$DATA"; install -d -m 700 /var/backups/malakam

# Node: use a good one already on the server, otherwise a private copy that no other site sees
NODE=""; for n in /usr/bin/node /usr/local/bin/node "$APP/node/bin/node"; do if [ -x "$n" ] && [ "$("$n" -p 'process.versions.node.split(".")[0]')" -ge 20 ]; then NODE=$n; break; fi; done
if [ -z "$NODE" ]; then
  case $(uname -m) in x86_64) A=x64;; aarch64) A=arm64;; *) echo "Unknown processor $(uname -m)"; exit 1;; esac
  T=$(mktemp -d); F="node-$NODE_V-linux-$A.tar.gz"; echo "Downloading Node $NODE_V"
  curl -fsSL -o "$T/$F" "https://nodejs.org/dist/$NODE_V/$F"; curl -fsSL -o "$T/sums" "https://nodejs.org/dist/$NODE_V/SHASUMS256.txt"
  (cd "$T" && grep " $F\$" sums | sha256sum -c - >/dev/null) || { echo "Node download is damaged, try again."; exit 1; }
  rm -rf "$APP/node"; mkdir "$APP/node"; tar xzf "$T/$F" -C "$APP/node" --strip-components=1; rm -rf "$T"; NODE=$APP/node/bin/node
fi

# settings are made once and kept on every update
if [ ! -f "$ENVF" ]; then
  P=""; for p in $(seq 8090 8130); do if ! (exec 3<>"/dev/tcp/127.0.0.1/$p") 2>/dev/null; then P=$p; break; fi; done; [ -n "$P" ] || { echo "No free port between 8090 and 8130."; exit 1; }
  (umask 077; printf 'PORT=%s\nHOST=127.0.0.1\nTRUST_PROXY=1\nDATA_DIR=%s\nINVITE_CODE=%s\n' "$P" "$DATA" "$(od -An -N8 -tx1 /dev/urandom | tr -d ' \n')" > "$ENVF")
fi
grep -q '^MESHY_API_KEY=' "$ENVF" || printf 'MESHY_API_KEY=\nMODELS_PER_SHOP=10\nMODELS_PER_MONTH=60\n' >> "$ENVF"
grep -q '^ADMIN_CODE=.' "$ENVF" || printf 'ADMIN_CODE=%s\n' "$(od -An -N12 -tx1 /dev/urandom | tr -d ' \n')" >> "$ENVF"
PORT=$(sed -n 's/^PORT=//p' "$ENVF")

for d in js assets vendor server index.html privacy.html admin.html package.json README.md; do rm -rf "${APP:?}/$d.new"; cp -r "$SRC/$d" "$APP/$d.new"; rm -rf "${APP:?}/$d"; mv "$APP/$d.new" "$APP/$d"; done
rm -rf "$APP/server/data"; chown -R root:root "$APP"; chmod -R u=rwX,go=rX "$APP"

cat > /etc/systemd/system/malakam.service <<U
[Unit]
Description=Malakam room planner
After=network.target
[Service]
User=malakam-app
Group=malakam-app
EnvironmentFile=$ENVF
ExecStart=$NODE $APP/server/server.js
Restart=always
RestartSec=3
MemoryMax=600M
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$DATA
[Install]
WantedBy=multi-user.target
U
cat > /etc/systemd/system/malakam-backup.service <<U
[Unit]
Description=Back up Malakam data
[Service]
Type=oneshot
ExecStart=/bin/sh -c 'umask 077; tar czf /var/backups/malakam/data-\$(date +%%F).tar.gz -C $DATA . && ls -1t /var/backups/malakam/data-*.tar.gz | tail -n +15 | xargs -r rm -f'
U
cat > /etc/systemd/system/malakam-backup.timer <<U
[Unit]
Description=Daily Malakam backup
[Timer]
OnCalendar=daily
Persistent=true
[Install]
WantedBy=timers.target
U
systemctl stop malakam.service 2>/dev/null || true; chown -R malakam-app:malakam-app "$DATA"
systemctl daemon-reload; systemctl enable --quiet malakam.service malakam-backup.timer; systemctl restart malakam.service; systemctl start malakam-backup.timer
for i in $(seq 1 20); do curl -fsS "http://127.0.0.1:$PORT/api/health" 2>/dev/null | grep -q malakam && OK=1 && break; sleep .5; done
[ "${OK:-}" = 1 ] || { echo "Malakam did not start. Send this to Claude:"; journalctl -u malakam -n 20 --no-pager; exit 1; }
echo; echo "Malakam is running."; echo "  Reverse Proxy URL for CloudPanel:  http://127.0.0.1:$PORT"; echo "  Invite code for shops (keep it private):  $(sed -n 's/^INVITE_CODE=//p' "$ENVF")"; echo "  Your admin code for https://malakam.com/admin.html (never share it):  $(sed -n 's/^ADMIN_CODE=//p' "$ENVF")"
