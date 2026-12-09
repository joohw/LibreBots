"""Small, bounded GUI actions on the same display exported to viewers."""
import base64
import json
import os
import subprocess
import sys
import time
import uuid

action = json.loads(base64.b64decode(sys.argv[1]))


def run(*args, **kwargs):
    return subprocess.run(args, check=True, timeout=5, stdout=subprocess.DEVNULL, **kwargs)


kind = action["action"]
if kind in ("click", "double_click", "move"):
    # --sync waits for a motion event, which never arrives when already there.
    run("xdotool", "mousemove", str(action["x"]), str(action["y"]))
    if kind != "move":
        run("xdotool", "click", "--repeat", "2" if kind == "double_click" else "1",
            "--delay", "100", str(action.get("button", 1)))
elif kind == "scroll":
    run("xdotool", "click", "--repeat", str(action.get("amount", 3)),
        "--delay", "50", "4" if action["direction"] == "up" else "5")
elif kind == "type":
    # Clipboard paste supports Unicode, including Chinese input.
    process = subprocess.Popen(["xclip", "-quiet", "-selection", "clipboard"],
                               stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    process.stdin.write(action["text"].encode("utf-8"))
    process.stdin.close()
    try:
        # Wait until xclip owns the selection before sending the paste shortcut.
        # Process startup can exceed a fixed delay on a busy desktop.
        for attempt in range(50):
            clipboard = subprocess.run(["xclip", "-out", "-selection", "clipboard"],
                                       capture_output=True, timeout=1)
            if clipboard.returncode == 0 and clipboard.stdout == action["text"].encode("utf-8"):
                break
            time.sleep(0.02)
        else:
            raise RuntimeError("Desktop clipboard did not become ready")
        window = subprocess.check_output(["xdotool", "getwindowfocus"], timeout=5).decode().strip()
        window_class = subprocess.check_output(["xprop", "-id", window, "WM_CLASS"], timeout=5).lower()
        paste_key = "ctrl+shift+v" if b"xfce4-terminal" in window_class else "ctrl+v"
        run("xdotool", "key", "--clearmodifiers", paste_key)
        time.sleep(1)
    finally:
        process.terminate()
        process.wait(timeout=5)
elif kind == "key":
    run("xdotool", "key", "--clearmodifiers", "--", action["key"])

time.sleep(0.15)
directory = "/workspace/screenshots"
os.makedirs(directory, exist_ok=True)
path = os.path.join(directory, "screen-" + uuid.uuid4().hex + ".png")
run("scrot", "-o", path)
with open(path, "rb") as image:
    print(json.dumps({"image": base64.b64encode(image.read()).decode("ascii"), "path": path}))
