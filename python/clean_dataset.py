"""
Surgical Embedded-Text Removal Pipeline for ISL_Gifs/ and letters/.

Safety guarantees:
- NEVER modifies, overwrites, renames, or deletes original files in ISL_Gifs/ or letters/.
- Writes cleaned outputs strictly to ISL_Gifs_clean/ and letters_clean/.
- Uses pixel-accurate HSV text segmentation + small dilation + OpenCV Telea inpainting
  (never uses large rectangular masks or blurs the whole image).
- Preserves GIF frame count, frame order, per-frame duration, loop count, and dimensions.
"""

import argparse
import json
import os
import shutil
from pathlib import Path
import cv2
import numpy as np
from PIL import Image


def build_text_mask(bgr: np.ndarray, is_letter: bool = False) -> np.ndarray:
    """
    Build a tight pixel-level mask of embedded green English text.
    Excludes non-text regions by filtering connected components.
    """
    h, w = bgr.shape[:2]
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)

    # Bright green overlay text (stricter hue/saturation for warm-toned letter sketches)
    if is_letter:
        raw_mask = cv2.inRange(hsv, np.array([45, 85, 70]), np.array([92, 255, 255]))
    else:
        raw_mask = cv2.inRange(hsv, np.array([34, 45, 65]), np.array([96, 255, 255]))

    num_labels, labels, stats, _ = cv2.connectedComponentsWithStats(raw_mask)
    filtered = np.zeros((h, w), dtype=np.uint8)

    for i in range(1, num_labels):
        x, y, bw, bh, area = stats[i]
        # Ignore 1-4px compression speckles
        if area < 5:
            continue
        # Ignore huge non-text blocks
        if bw > w * 0.35 or bh > h * 0.25:
            continue
        # For letters/, only target the corner letter label (top-right / top-left)
        if is_letter and (y > h * 0.35):
            continue
        filtered[labels == i] = 255

    if np.count_nonzero(filtered) == 0:
        return filtered

    # 3x3 dilation (2 iterations) to cover anti-aliased green edge halos completely
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    dilated = cv2.dilate(filtered, kernel, iterations=2)
    return dilated


def compute_outside_mask_diff(orig_bgr: np.ndarray, clean_bgr: np.ndarray, mask: np.ndarray) -> float:
    """
    Measure mean absolute pixel difference outside the inpainted text mask.
    Should be ~0.0, proving hands, face, body, and background are untouched.
    """
    outside = mask == 0
    if not np.any(outside):
        return 0.0
    diff = np.abs(orig_bgr.astype(np.int16) - clean_bgr.astype(np.int16))
    return float(np.mean(diff[outside]))


def process_image_file(src_path: Path, dst_path: Path, is_letter: bool = False) -> dict:
    """Process a static JPG/JPEG/PNG image."""
    with Image.open(src_path) as im:
        width, height = im.size
        rgb = np.array(im.convert("RGB"))

    bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    mask = build_text_mask(bgr, is_letter=is_letter)
    mask_pixels = int(np.count_nonzero(mask))

    if mask_pixels == 0:
        shutil.copy2(src_path, dst_path)
        return {
            "original_filename": src_path.name,
            "clean_filename": dst_path.name,
            "width": width,
            "height": height,
            "frames": 1,
            "text_pixels_removed": 0,
            "outside_mask_diff": 0.0,
            "status": "copied_no_text_detected",
            "requires_manual_review": False,
        }

    cleaned_bgr = cv2.inpaint(bgr, mask, inpaintRadius=3, flags=cv2.INPAINT_TELEA)
    outside_diff = compute_outside_mask_diff(bgr, cleaned_bgr, mask)
    remaining_mask = build_text_mask(cleaned_bgr, is_letter=is_letter)
    remaining_pixels = int(np.count_nonzero(remaining_mask))

    cleaned_rgb = cv2.cvtColor(cleaned_bgr, cv2.COLOR_BGR2RGB)
    Image.fromarray(cleaned_rgb).save(dst_path, quality=95)

    needs_review = remaining_pixels > 20 or outside_diff > 1.0
    return {
        "original_filename": src_path.name,
        "clean_filename": dst_path.name,
        "width": width,
        "height": height,
        "frames": 1,
        "text_pixels_removed": mask_pixels,
        "remaining_text_pixels": remaining_pixels,
        "outside_mask_diff": round(outside_diff, 4),
        "status": "cleaned" if not needs_review else "cleaned_needs_review",
        "requires_manual_review": needs_review,
    }


def process_gif_file(src_path: Path, dst_path: Path) -> dict:
    """Process every frame of an animated GIF while preserving timing, order, and loop."""
    with Image.open(src_path) as im:
        n_frames = getattr(im, "n_frames", 1)
        width, height = im.size
        loop = im.info.get("loop", 0)
        frames_bgr = []
        durations = []

        for idx in range(n_frames):
            im.seek(idx)
            durations.append(int(im.info.get("duration", 100)))
            rgb = np.array(im.convert("RGB"))
            frames_bgr.append(cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR))

    masks = [build_text_mask(f, is_letter=False) for f in frames_bgr]
    total_mask_pixels = sum(int(np.count_nonzero(m)) for m in masks)

    if total_mask_pixels == 0:
        shutil.copy2(src_path, dst_path)
        return {
            "original_filename": src_path.name,
            "clean_filename": dst_path.name,
            "width": width,
            "height": height,
            "frames": n_frames,
            "total_duration_ms": sum(durations),
            "text_pixels_removed": 0,
            "outside_mask_diff": 0.0,
            "status": "copied_no_text_detected",
            "requires_manual_review": False,
        }

    # Build a temporal-consistent union mask across neighboring frames so static text
    # never flickers or reappears in any frame.
    cleaned_pil_frames = []
    outside_diffs = []
    remaining_pixels_total = 0

    for idx, bgr in enumerate(frames_bgr):
        m = masks[idx].copy()
        if idx > 0:
            m = cv2.bitwise_or(m, masks[idx - 1])
        if idx + 1 < len(masks):
            m = cv2.bitwise_or(m, masks[idx + 1])

        if np.count_nonzero(m) > 0:
            cleaned_bgr = cv2.inpaint(bgr, m, inpaintRadius=3, flags=cv2.INPAINT_TELEA)
            outside_diffs.append(compute_outside_mask_diff(bgr, cleaned_bgr, m))
            remaining_pixels_total += int(np.count_nonzero(build_text_mask(cleaned_bgr)))
        else:
            cleaned_bgr = bgr
            outside_diffs.append(0.0)

        cleaned_rgb = cv2.cvtColor(cleaned_bgr, cv2.COLOR_BGR2RGB)
        cleaned_pil_frames.append(
            Image.fromarray(cleaned_rgb).convert("P", palette=Image.Palette.ADAPTIVE, colors=256)
        )

    cleaned_pil_frames[0].save(
        dst_path,
        save_all=True,
        append_images=cleaned_pil_frames[1:],
        duration=durations,
        loop=loop,
        disposal=2,
    )

    avg_outside_diff = float(np.mean(outside_diffs)) if outside_diffs else 0.0
    needs_review = remaining_pixels_total > (25 * n_frames) or avg_outside_diff > 1.0

    return {
        "original_filename": src_path.name,
        "clean_filename": dst_path.name,
        "width": width,
        "height": height,
        "frames": n_frames,
        "total_duration_ms": sum(durations),
        "text_pixels_removed": total_mask_pixels,
        "remaining_text_pixels": remaining_pixels_total,
        "outside_mask_diff": round(avg_outside_diff, 4),
        "status": "cleaned" if not needs_review else "cleaned_needs_review",
        "requires_manual_review": needs_review,
    }


def main():
    parser = argparse.ArgumentParser(description="Clean embedded English text from ISL assets.")
    parser.add_argument(
        "--sample",
        action="store_true",
        help="Process only a small representative sample instead of the full dataset.",
    )
    args = parser.parse_args()

    project_root = Path(__file__).resolve().parent.parent
    out_gifs = project_root / "ISL_Gifs_clean"
    out_letters = project_root / "letters_clean"
    out_gifs.mkdir(exist_ok=True)
    out_letters.mkdir(exist_ok=True)

    sample_gifs = [
        "good morning.gif",   # Phrase GIF with embedded green text
        "are you busy.gif",   # Multi-frame phrase GIF with text
        "hello.gif",          # GIF without embedded text
        "cat.gif",            # GIF with watermark near edge
    ]
    sample_letters = ["a.jpg", "b.jpg"]

    manifest = {"mode": "sample" if args.sample else "full", "ISL_Gifs_clean": [], "letters_clean": []}

    gif_dir = project_root / "ISL_Gifs"
    gif_files = sample_gifs if args.sample else sorted(os.listdir(gif_dir))
    for name in gif_files:
        src = gif_dir / name
        if not src.is_file():
            continue
        ext = src.suffix.lower()
        dst = out_gifs / name
        if ext == ".gif":
            manifest["ISL_Gifs_clean"].append(process_gif_file(src, dst))
        elif ext in (".jpg", ".jpeg", ".png"):
            manifest["ISL_Gifs_clean"].append(process_image_file(src, dst, is_letter=True))

    letter_dir = project_root / "letters"
    letter_files = sample_letters if args.sample else sorted(os.listdir(letter_dir))
    for name in letter_files:
        src = letter_dir / name
        if not src.is_file():
            continue
        ext = src.suffix.lower()
        if ext in (".jpg", ".jpeg", ".png"):
            dst = out_letters / name
            manifest["letters_clean"].append(process_image_file(src, dst, is_letter=True))

    manifest_path = project_root / "clean_manifest.json"
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    print(json.dumps(manifest, indent=2))


if __name__ == "__main__":
    main()
