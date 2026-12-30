#!/usr/bin/env python3
"""Pixel comparison sheet & trend metrics (palette, SSIM structure, CIE76 deltaE)."""
import argparse
import json
import os
import numpy as np
from PIL import Image, ImageFilter

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
REF_DIR = os.path.join(SCRIPT_DIR, "reference")
REFS = {
    "title": os.path.join(REF_DIR, "title.jpg"),
    "gameplay": os.path.join(REF_DIR, "gameplay.jpg"),
}


def srgb_to_lab(arr: np.ndarray) -> np.ndarray:
    """Convert uint8 RGB image (H,W,3) to CIE LAB float32."""
    rgb = arr.astype(np.float32) / 255.0
    mask = rgb > 0.04045
    lin = np.where(mask, ((rgb + 0.055) / 1.055) ** 2.4, rgb / 12.92)
    # D65 matrix
    X = lin[..., 0] * 0.4124564 + lin[..., 1] * 0.3575761 + lin[..., 2] * 0.1804375
    Y = lin[..., 0] * 0.2126729 + lin[..., 1] * 0.7151522 + lin[..., 2] * 0.0721750
    Z = lin[..., 0] * 0.0193339 + lin[..., 1] * 0.1191920 + lin[..., 2] * 0.9503041
    X /= 0.95047
    Z /= 1.08883
    eps = 0.008856
    kappa = 903.3
    fx = np.where(X > eps, np.cbrt(X), (kappa * X + 16.0) / 116.0)
    fy = np.where(Y > eps, np.cbrt(Y), (kappa * Y + 16.0) / 116.0)
    fz = np.where(Z > eps, np.cbrt(Z), (kappa * Z + 16.0) / 116.0)
    L = 116.0 * fy - 16.0
    a = 500.0 * (fx - fy)
    b = 200.0 * (fy - fz)
    return np.stack([L, a, b], axis=-1)


def lab_hist_intersection(lab_ref: np.ndarray, lab_ren: np.ndarray, grid: int = 4, bins: int = 6) -> float:
    h, w, _ = lab_ref.shape
    ranges = [(0.0, 100.0), (-110.0, 110.0), (-110.0, 110.0)]
    scores = []
    for gy in range(grid):
        y0, y1 = gy * h // grid, (gy + 1) * h // grid
        for gx in range(grid):
            x0, x1 = gx * w // grid, (gx + 1) * w // grid
            r_patch = lab_ref[y0:y1, x0:x1].reshape(-1, 3)
            g_patch = lab_ren[y0:y1, x0:x1].reshape(-1, 3)
            hr, _ = np.histogramdd(r_patch, bins=bins, range=ranges)
            hg, _ = np.histogramdd(g_patch, bins=bins, range=ranges)
            hr = hr / max(1.0, hr.sum())
            hg = hg / max(1.0, hg.sum())
            scores.append(float(np.minimum(hr, hg).sum()) * 100.0)
    return float(np.mean(scores))


def ssim_gray(img_ref: Image.Image, img_ren: Image.Image) -> float:
    a = np.asarray(img_ref.convert("L").filter(ImageFilter.GaussianBlur(1.5)).resize((160, 90), Image.Resampling.BILINEAR), dtype=np.float64)
    b = np.asarray(img_ren.convert("L").filter(ImageFilter.GaussianBlur(1.5)).resize((160, 90), Image.Resampling.BILINEAR), dtype=np.float64)
    C1 = (0.01 * 255) ** 2
    C2 = (0.03 * 255) ** 2
    mu_a, mu_b = a.mean(), b.mean()
    sig_a = a.var()
    sig_b = b.var()
    sig_ab = ((a - mu_a) * (b - mu_b)).mean()
    num = (2 * mu_a * mu_b + C1) * (2 * sig_ab + C2)
    den = (mu_a ** 2 + mu_b ** 2 + C1) * (sig_a + sig_b + C2)
    return float(num / den)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dir", required=True, help="Round directory containing title.png and gameplay.png")
    args = parser.parse_args()

    metrics = {}
    for shot, ref_path in REFS.items():
        ren_path = os.path.join(args.dir, f"{shot}.png")
        if not os.path.exists(ren_path):
            print(f"[score] Skipping missing {ren_path}")
            continue
        ref = Image.open(ref_path).convert("RGB")
        ren = Image.open(ren_path).convert("RGB")
        if ren.size != ref.size:
            ren = ren.resize(ref.size, Image.Resampling.BICUBIC)

        w, h = ref.size
        # Compare image: ref | ren on top, centered 50% blend underneath
        half_w, half_h = w // 2, h // 2
        ref_sm = ref.resize((half_w, half_h), Image.Resampling.BILINEAR)
        ren_sm = ren.resize((half_w, half_h), Image.Resampling.BILINEAR)
        blend = Image.blend(ref_sm, ren_sm, 0.5)
        canvas = Image.new("RGB", (w, h), (22, 24, 30))
        canvas.paste(ref_sm, (0, 0))
        canvas.paste(ren_sm, (half_w, 0))
        canvas.paste(blend, (half_w // 2, half_h))
        cmp_path = os.path.join(args.dir, f"compare_{shot}.png")
        canvas.save(cmp_path)

        # Metrics at 336x189 for fast exact LAB stats
        ref_m = np.asarray(ref.resize((336, 189), Image.Resampling.BILINEAR))
        ren_m = np.asarray(ren.resize((336, 189), Image.Resampling.BILINEAR))
        lab_ref = srgb_to_lab(ref_m)
        lab_ren = srgb_to_lab(ren_m)
        palette = round(lab_hist_intersection(lab_ref, lab_ren), 2)
        structure = round(ssim_gray(ref, ren) * 100.0, 2)
        delta_e = round(float(np.linalg.norm(lab_ref - lab_ren, axis=-1).mean()), 2)
        metrics[shot] = {
            "palette": palette,
            "structure": structure,
            "meanDeltaE": delta_e,
        }
        print(f"[score] {shot}: palette={palette:.2f} structure(SSIM*100)={structure:.2f} meanDeltaE={delta_e:.2f}")

    metrics_path = os.path.join(args.dir, "metrics.json")
    with open(metrics_path, "w") as f:
        json.dump(metrics, f, indent=2)
    print(f"[score] Wrote {metrics_path}")


if __name__ == "__main__":
    main()
