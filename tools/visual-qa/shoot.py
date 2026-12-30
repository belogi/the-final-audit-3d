#!/usr/bin/env python3
"""Deterministic screenshot capture for The Final Audit 3D visual QA."""
import argparse
import json
import os
import sys
from playwright.sync_api import sync_playwright

SHOTS = ["title", "gameplay", "char"]

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True, help="Output directory for round screenshots")
    parser.add_argument("--url", default="http://localhost:4173", help="Base preview server URL")
    parser.add_argument("--shots", nargs="*", default=SHOTS, help="Which shots to capture")
    args = parser.parse_args()

    os.makedirs(args.out, exist_ok=True)
    console_log = {}
    had_error = False

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--use-gl=angle",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--ignore-gpu-blocklist",
                "--disable-dev-shm-usage",
            ],
        )
        context = browser.new_context(viewport={"width": 1344, "height": 756}, device_scale_factor=1)
        for shot in args.shots:
            page = context.new_page()
            errors = []
            page.on("console", lambda msg, e=errors: e.append({"type": msg.type, "text": msg.text}) if msg.type == "error" else None)
            page.on("pageerror", lambda err, e=errors: e.append({"type": "pageerror", "text": str(err)}))

            target = f"{args.url}/?shot={shot}"
            print(f"[shoot] Loading {target} ...", flush=True)
            page.goto(target, wait_until="domcontentloaded", timeout=60000)
            page.wait_for_selector('body[data-shot-ready="1"]', timeout=90000)
            # Let one final paint settle
            page.wait_for_timeout(150)
            out_path = os.path.join(args.out, f"{shot}.png")
            page.screenshot(path=out_path, animations="allow")
            print(f"[shoot] Saved {out_path} ({len(errors)} errors)", flush=True)
            console_log[shot] = errors
            if errors:
                had_error = True
            page.close()
        browser.close()

    with open(os.path.join(args.out, "console.json"), "w") as f:
        json.dump(console_log, f, indent=2)

    if had_error:
        print("[shoot] WARNING: console/page errors detected!", file=sys.stderr)
        sys.exit(2)

if __name__ == "__main__":
    main()
