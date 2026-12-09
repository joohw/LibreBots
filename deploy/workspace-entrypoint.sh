#!/bin/bash
set -euo pipefail

export DISPLAY=:99
export XDG_RUNTIME_DIR=/tmp/runtime-agent
mkdir -p "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"
# A restarted container can retain the previous X server's lock files.
rm -f /tmp/.X99-lock /tmp/.X11-unix/X99
Xvfb "$DISPLAY" -screen 0 1440x900x24 -nolisten tcp &
xpid=$!
trap 'kill $(jobs -pr) 2>/dev/null || true; wait || true' EXIT
for attempt in {1..100}; do
  if xdpyinfo -display "$DISPLAY" >/dev/null 2>&1; then break; fi
  sleep 0.1
done
xdpyinfo -display "$DISPLAY" >/dev/null
dbus-run-session -- startxfce4 &
desktop_pid=$!
# No host ports are published. The API is the only browser-facing gateway.
# Separate servers enforce view-only access even for a modified client.
x11vnc -display "$DISPLAY" -rfbport 5900 -forever -shared -nopw -noxdamage -repeat -xkb &
control_pid=$!
x11vnc -display "$DISPLAY" -rfbport 5901 -forever -shared -nopw -noxdamage -viewonly &
view_pid=$!
# Exit on failure so Docker can restart the complete graphical session.
wait -n "$xpid" "$desktop_pid" "$control_pid" "$view_pid"
exit 1
