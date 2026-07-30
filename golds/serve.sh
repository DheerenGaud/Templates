#!/usr/bin/env bash
#
# serve.sh — serve this folder and print a public URL to share.
#
#   ./serve.sh              # VS Code dev tunnel: same URL every run
#   ./serve.sh --cf         # Cloudflare quick tunnel: random URL, no login
#   ./serve.sh --port 9000  # use a different local port
#
# Ctrl-C stops the local server and the tunnel.
#
# The dev tunnel is a *named* tunnel ("bhawani") on your Microsoft account, so
# the URL survives restarts — that's the whole point of using it over the
# Cloudflare quick tunnels, which mint a new random hostname each time.

set -uo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TUNNEL_NAME="bhawani"
PORT=8787
MODE="devtunnel"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --cf|--cloudflare) MODE="cloudflare"; shift ;;
    --port) PORT="$2"; shift 2 ;;
    -h|--help) sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)"; exit 1 ;;
  esac
done

LOGDIR="${TMPDIR:-/tmp}/bhawani-serve"; mkdir -p "$LOGDIR"
TUN_LOG="$LOGDIR/tunnel.log"
HTTP_LOG="$LOGDIR/http.log"
SERVER_PID=""; TUNNEL_PID=""; URL=""

bold=$'\033[1m'; dim=$'\033[2m'; grn=$'\033[32m'; red=$'\033[31m'; ylw=$'\033[33m'; off=$'\033[0m'

cleanup() {
  echo; echo "${dim}Shutting down…${off}"
  [[ -n "$TUNNEL_PID" ]] && kill "$TUNNEL_PID" 2>/dev/null
  [[ -n "$SERVER_PID" ]] && kill "$SERVER_PID" 2>/dev/null
  wait 2>/dev/null; exit 0
}
trap cleanup INT TERM

# devtunnel prints a noisy "you are using an older version" nag on every call.
dt() { devtunnel "$@" 2>&1 | grep -viE "older version|Direct download|Package manager|aka\.ms/TunnelsCli|^- |^$"; }

# This Mac's resolver is slow to pick up fresh tunnel hostnames, so probe over
# DNS-over-HTTPS. Browsers do their own DoH and work even when curl can't resolve.
DOH=()
curl --help all 2>/dev/null | grep -q -- '--doh-url' && DOH=(--doh-url https://1.1.1.1/dns-query)
probe() { curl -s -o /dev/null -w '%{http_code}' --max-time 12 "${DOH[@]}" "$1/" 2>/dev/null; }

# ---------- preflight ----------
command -v python3 >/dev/null || { echo "${red}python3 not found.${off}"; exit 1; }
[[ -f "$DIR/index.html" ]] || echo "${ylw}Warning:${off} no index.html here — you'll get a file listing."

if [[ "$MODE" == "devtunnel" ]]; then
  if ! command -v devtunnel >/dev/null; then
    echo "${ylw}devtunnel not installed${off} (brew install devtunnel) — falling back to Cloudflare."
    MODE="cloudflare"
  elif ! devtunnel user show 2>/dev/null | grep -qi "logged in"; then
    echo "${ylw}Not logged in to devtunnel.${off} Run:  devtunnel user login"
    echo "${dim}Falling back to Cloudflare for now.${off}"
    MODE="cloudflare"
  fi
fi
if [[ "$MODE" == "cloudflare" ]] && ! command -v cloudflared >/dev/null; then
  echo "${red}cloudflared not installed.${off}  brew install cloudflared"; exit 1
fi

# The fixed URL is bound to a specific port, so don't silently drift off it.
if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  if curl -fsS -o /dev/null --max-time 3 "http://127.0.0.1:$PORT/"; then
    echo "${dim}Reusing the server already on port $PORT.${off}"
  else
    echo "${red}Port $PORT is busy with something else.${off} Free it, or pass --port."; exit 1
  fi
else
  python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$DIR" >"$HTTP_LOG" 2>&1 &
  SERVER_PID=$!
  sleep 1
  curl -fsS -o /dev/null --max-time 5 "http://127.0.0.1:$PORT/" || {
    echo "${red}Local server failed to start.${off} See $HTTP_LOG"; cleanup; }
fi
echo "${grn}✓${off} Serving ${bold}$DIR${off} on http://127.0.0.1:$PORT"

# ---------- tunnel ----------
start_devtunnel() {
  dt show "$TUNNEL_NAME" >/dev/null 2>&1 || \
    dt create "$TUNNEL_NAME" --allow-anonymous -d "Bhawani Jewellers site preview" >/dev/null
  dt port list "$TUNNEL_NAME" 2>/dev/null | grep -q "\b$PORT\b" || \
    dt port create "$TUNNEL_NAME" -p "$PORT" --protocol http >/dev/null

  : >"$TUN_LOG"
  devtunnel host "$TUNNEL_NAME" >"$TUN_LOG" 2>&1 &
  TUNNEL_PID=$!

  local i
  for ((i = 0; i < 40; i++)); do
    # -a: the log carries ANSI/control bytes, so grep would otherwise call it
    # binary and print "Binary file ... matches" instead of the match itself.
    URL=$(grep -aEo "https://[a-z0-9-]+-$PORT\.[a-z0-9]+\.devtunnels\.ms" "$TUN_LOG" | head -1)
    [[ -n "$URL" ]] && return 0
    kill -0 "$TUNNEL_PID" 2>/dev/null || { echo "${red}devtunnel exited.${off} See $TUN_LOG"; return 1; }
    sleep 1
  done
  echo "${red}Timed out waiting for the dev tunnel URL.${off} See $TUN_LOG"; return 1
}

start_cloudflared() {
  : >"$TUN_LOG"
  cloudflared tunnel --url "http://127.0.0.1:$PORT" >"$TUN_LOG" 2>&1 &
  TUNNEL_PID=$!
  local i
  for ((i = 0; i < 45; i++)); do
    URL=$(grep -aEo 'https://[a-z0-9-]+\.trycloudflare\.com' "$TUN_LOG" | head -1)
    [[ -n "$URL" ]] && return 0
    kill -0 "$TUNNEL_PID" 2>/dev/null || { echo "${red}cloudflared exited.${off} See $TUN_LOG"; return 1; }
    sleep 1
  done
  echo "${red}Timed out waiting for a tunnel URL.${off} See $TUN_LOG"; return 1
}

start_tunnel() { [[ "$MODE" == "devtunnel" ]] && start_devtunnel || start_cloudflared; }

await_ready() {
  local i code
  for ((i = 0; i < 25; i++)); do
    code=$(probe "$URL")
    [[ "$code" =~ ^[23] ]] && { echo "  ${grn}✓ live${off}"; return 0; }
    sleep 2
  done
  echo "  ${ylw}!${off} ${dim}Not confirmed from here (status ${code:-000}) — try it in your browser.${off}"
}

banner() {
  echo
  echo "  ${bold}${grn}$URL${off}"
  echo
  command -v pbcopy >/dev/null && { printf '%s' "$URL" | pbcopy; echo "  ${dim}(copied to clipboard)${off}"; }
  [[ "$MODE" == "devtunnel" ]] \
    && echo "  ${dim}Fixed URL — same link every run.${off}" \
    || echo "  ${dim}Temporary URL — changes on every restart.${off}"
  echo "  ${dim}Public and unauthenticated. Ctrl-C to stop.${off}"
  echo
}

echo "${dim}Opening ${MODE} tunnel…${off}"
start_tunnel || cleanup

# Never hand out (or copy to the clipboard) something that isn't a real URL.
[[ "$URL" =~ ^https://[a-z0-9.-]+$ ]] || {
  echo "${red}Could not parse a tunnel URL.${off} Got: ${URL:-<empty>}"
  echo "${dim}See $TUN_LOG${off}"; cleanup; }

banner
await_ready

# ---------- keep it alive ----------
fails=0
while true; do
  sleep 30
  if [[ -n "$SERVER_PID" ]] && ! kill -0 "$SERVER_PID" 2>/dev/null; then
    echo "${red}Local server died.${off} See $HTTP_LOG"; cleanup
  fi

  if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
    fails=2                       # process gone — reconnect now
  else
    code=$(probe "$URL")          # 5xx means the edge is up but not routing to us
    [[ "$code" =~ ^[23] ]] && { fails=0; continue; }
    fails=$((fails + 1))
  fi
  [[ $fails -lt 2 ]] && continue  # ride out a single blip

  echo "${ylw}Tunnel stopped responding — reconnecting…${off}"
  kill "$TUNNEL_PID" 2>/dev/null; wait "$TUNNEL_PID" 2>/dev/null
  old="$URL"
  if start_tunnel; then
    [[ "$URL" == "$old" ]] && echo "${grn}✓${off} Reconnected — same URL." || { echo "${grn}✓${off} Reconnected, ${bold}new URL:${off}"; banner; }
    await_ready; fails=0
  else
    echo "${red}Reconnect failed. Retrying in 30s…${off}"
  fi
done
