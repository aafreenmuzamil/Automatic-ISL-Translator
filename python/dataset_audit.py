"""
Dataset Inventory & Embedded Text Audit Script for ISL_Gifs/ and letters/.
Read-only: never modifies, overwrites, or deletes original dataset files.
"""

import json
import os
from pathlib import Path
import cv2
import numpy as np
from PIL import Image


def detect_green_text_candidates(bgr: np.ndarray):
    """
    Detect bright green overlay characters/text regions using HSV thresholding
    and connected-component filtering.
    """
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, np.array([35, 90, 70]), np.array([95, 255, 255]))

    num_labels, _labels, stats, _centroids = cv2.connectedComponentsWithStats(mask)
    h, w = bgr.shape[:2]
    boxes = []
    for i in range(1, num_labels):
        x, y, bw, bh, area = stats[i]
        # Filter out single-pixel noise and huge regions
        if area >= 6 and bw < w * 0.45 and bh < h * 0.25:
            boxes.append((int(x), int(y), int(bw), int(bh), int(area)))
    return boxes


def classify_region(boxes, width, height):
    """Classify where detected text boxes sit and whether they approach the center signing area."""
    if not boxes:
        return "none", False

    min_x = min(b[0] for b in boxes)
    min_y = min(b[1] for b in boxes)
    max_x = max(b[0] + b[2] for b in boxes)
    max_y = max(b[1] + b[3] for b in boxes)

    # Check if any box enters the central signer region (middle 40% horizontally)
    overlaps_center = any(
        (b[0] + b[2] > width * 0.30 and b[0] < width * 0.70 and b[1] > height * 0.12)
        for b in boxes
    )

    cx = (min_x + max_x) / 2.0 / width
    cy = (min_y + max_y) / 2.0 / height
    if cy < 0.5 and cx < 0.5:
        region = "top-left"
    elif cy < 0.5 and cx >= 0.5:
        region = "top-right"
    elif cy >= 0.5 and cx >= 0.5:
        region = "bottom-right"
    else:
        region = "bottom-left"

    return f"{region} (x:{min_x}-{max_x}, y:{min_y}-{max_y})", overlaps_center


def audit_dataset(project_root: Path):
    inventory = {"ISL_Gifs": [], "letters": []}

    for folder in ["ISL_Gifs", "letters"]:
        folder_path = project_root / folder
        if not folder_path.exists():
            continue

        for name in sorted(os.listdir(folder_path)):
            fp = folder_path / name
            if not fp.is_file():
                continue
            ext = fp.suffix.lower()
            if ext not in (".gif", ".jpg", ".jpeg", ".png"):
                continue

            with Image.open(fp) as im:
                n_frames = getattr(im, "n_frames", 1)
                durations = []
                loop = im.info.get("loop", 0) if ext == ".gif" else None
                sample_indices = sorted(
                    set([0, n_frames // 4, n_frames // 2, (3 * n_frames) // 4, max(0, n_frames - 1)])
                )

                all_boxes = []
                for idx in range(n_frames):
                    im.seek(idx)
                    if ext == ".gif":
                        durations.append(int(im.info.get("duration", 100)))
                    if idx in sample_indices:
                        rgb = np.array(im.convert("RGB"))
                        bgr = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
                        all_boxes.extend(detect_green_text_candidates(bgr))

                location, overlaps_center = classify_region(all_boxes, im.width, im.height)
                inventory[folder].append(
                    {
                        "filename": name,
                        "ext": ext,
                        "width": im.width,
                        "height": im.height,
                        "frames": n_frames,
                        "durations_ms": durations if ext == ".gif" else [],
                        "total_duration_ms": sum(durations) if durations else 0,
                        "loop": loop,
                        "has_embedded_text": len(all_boxes) > 0,
                        "text_location": location,
                        "overlaps_signing_area": overlaps_center,
                        "requires_manual_review": overlaps_center,
                    }
                )

    return inventory


def main():
    project_root = Path(__file__).resolve().parent.parent
    inventory = audit_dataset(project_root)

    json_path = project_root / "dataset_audit_report.json"
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(inventory, f, indent=2)

    isl_items = inventory["ISL_Gifs"]
    letter_items = inventory["letters"]
    gif_items = [x for x in isl_items if x["ext"] == ".gif"]
    gifs_with_text = [x for x in gif_items if x["has_embedded_text"]]
    gifs_without_text = [x for x in gif_items if not x["has_embedded_text"]]
    gifs_review = [x for x in gif_items if x["requires_manual_review"]]
    letters_with_text = [x for x in letter_items if x["has_embedded_text"]]
    letters_review = [x for x in letter_items if x["requires_manual_review"]]

    lines = [
        "# ISL Dataset Audit Report",
        "",
        "Original directories (`ISL_Gifs/` and `letters/`) were scanned read-only and remain completely untouched.",
        "",
        "## Summary",
        f"- **ISL_Gifs total files**: {len(isl_items)} ({len(gif_items)} animated GIFs, {len(isl_items) - len(gif_items)} static JPGs)",
        f"- **GIFs with detected embedded green text/overlay**: {len(gifs_with_text)}",
        f"- **GIFs without detected green text**: {len(gifs_without_text)}",
        f"- **GIFs flagged for manual review (near/overlapping center signing area)**: {len(gifs_review)}",
        f"- **letters/ total files**: {len(letter_items)}",
        f"- **letters/ with detected embedded letter label**: {len(letters_with_text)}",
        f"- **letters/ flagged for manual review**: {len(letters_review)}",
        "",
        "## GIFs Flagged for Manual Review",
    ]
    if gifs_review:
        for item in gifs_review:
            lines.append(
                f"- `{item['filename']}` ({item['width']}x{item['height']}, {item['frames']} frames) — {item['text_location']}"
            )
    else:
        lines.append("- None")

    lines.extend(["", "## Letters Flagged for Manual Review"])
    if letters_review:
        for item in letters_review:
            lines.append(
                f"- `{item['filename']}` ({item['width']}x{item['height']}) — {item['text_location']}"
            )
    else:
        lines.append("- None")

    md_path = project_root / "dataset_audit_report.md"
    with open(md_path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    print(f"Audit complete: {json_path.name} and {md_path.name} written.")
    print(f"GIFs with text: {len(gifs_with_text)}, without text: {len(gifs_without_text)}, review: {len(gifs_review)}")
    print(f"Letters with text: {len(letters_with_text)}/{len(letter_items)}, review: {len(letters_review)}")


if __name__ == "__main__":
    main()
