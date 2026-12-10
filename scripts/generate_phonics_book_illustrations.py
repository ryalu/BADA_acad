#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generate 108 unified 3D Popo Decodable Book illustrations (12 books * [1 cover + 8 pages])
using OpenAI Images API (`gpt-image-1-mini` -> `gpt-image-1` -> `dall-e-3` fallback),
resize to 768x768 WebP in `public/assets/phonics-books/`, and render a QA contact sheet.
"""

import argparse
import base64
import concurrent.futures
import io
import json
import math
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from PIL import Image, ImageDraw, ImageFont

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JSON = os.path.join(ROOT_DIR, "data", "phonics_decodable_books.json")
OUT_DIR = os.path.join(ROOT_DIR, "public", "assets", "phonics-books")
DEFAULT_QA_SHEET = (
    r"C:\Users\USER\.gemini\antigravity\brain\7439b9b1-bf45-4da8-b8d4-fa26cf0166a9"
    r"\scratch\phonics_books_contact_sheet.png"
)


def load_openai_key() -> str:
    key = os.environ.get("OPENAI_API_KEY", "").strip()
    if key:
        return key
    env_path = os.path.join(ROOT_DIR, ".env")
    if os.path.exists(env_path):
        with open(env_path, "r", encoding="utf-8") as f:
            for line in f:
                s = line.strip()
                if not s or s.startswith("#") or "=" not in s:
                    continue
                k, v = s.split("=", 1)
                if k.strip() == "OPENAI_API_KEY":
                    return v.strip().strip('"').strip("'")
    return ""


def build_character_context(char_names: list, char_sheet: dict, scene_text: str) -> str:
    chosen = []
    hay = scene_text.lower()
    for cname in char_names:
        desc = char_sheet.get(cname)
        if not desc:
            continue
        if cname.lower() in hay or cname == "Popo":
            chosen.append(desc)
    if not chosen:
        for cname in char_names:
            desc = char_sheet.get(cname)
            if desc:
                chosen.append(desc)
    return " ".join(chosen)


def _post_image_req(api_key: str, payload_dict: dict) -> bytes:
    url = "https://api.openai.com/v1/images/generations"
    body = json.dumps(payload_dict).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
        },
    )
    with urllib.request.urlopen(req, timeout=110) as resp:
        payload = json.loads(resp.read().decode("utf-8"))
    item = (payload.get("data") or [{}])[0]
    b64 = item.get("b64_json", "")
    if b64:
        return base64.b64decode(b64)
    img_url = item.get("url", "")
    if img_url:
        with urllib.request.urlopen(img_url, timeout=60) as img_resp:
            return img_resp.read()
    raise RuntimeError(f"Empty b64_json and url in response: {list(item.keys())}")


def call_openai_image(api_key: str, prompt: str) -> bytes:
    models = ["gpt-image-2", "gpt-image-2.6-flare", "gpt-image-2.5-flare", "gpt-image-2.6-sunburst"]
    errors = []

    for model in models:
        preferred = {
            "model": model,
            "prompt": prompt[:3800],
            "size": "1024x1024",
            "quality": "low",
            "output_format": "webp",
            "output_compression": 85,
        }
        minimal = {
            "model": model,
            "prompt": prompt[:3800],
            "size": "1024x1024",
        }
        use_minimal = False

        for attempt in range(4):
            payload_dict = minimal if use_minimal else preferred
            try:
                return _post_image_req(api_key, payload_dict)
            except urllib.error.HTTPError as e:
                err_txt = e.read().decode("utf-8", errors="ignore")
                errors.append(f"HTTP {e.code} ({model}{' minimal' if use_minimal else ''}): {err_txt[:260]}")
                if (
                    e.code == 400
                    and not use_minimal
                    and ("unknown_parameter" in err_txt or "invalid_value" in err_txt)
                    and any(k in err_txt for k in ("quality", "output_format", "output_compression"))
                ):
                    use_minimal = True
                    continue
                if e.code in (429, 500, 502, 503, 504) and attempt < 3:
                    time.sleep(2.5 * (2 ** attempt))
                    continue
                break
            except Exception as e:
                errors.append(f"{model}: {e}")
                if attempt < 3:
                    time.sleep(2.5 * (2 ** attempt))
                    continue
                break

    raise RuntimeError(" | ".join(errors) if errors else "Image generation failed")


def save_resized_webp(raw_bytes: bytes, dest_path: str, size_px: int = 768) -> int:
    img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    img = img.resize((size_px, size_px), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    img.save(dest_path, format="WEBP", quality=82, method=6)
    return os.path.getsize(dest_path)


def build_qa_contact_sheet(books: list, out_path: str):
    entries = []
    for idx, book in enumerate(books):
        bid = book["id"]
        sample_p = (idx * 3) % len(book["pages"])
        entries.append((f"{bid}_cover", f"{book['title']} (Cover)", os.path.join(OUT_DIR, f"{bid}_cover.webp")))
        entries.append((f"{bid}_p{sample_p}", f"{book['title']} (P{sample_p + 1})", os.path.join(OUT_DIR, f"{bid}_p{sample_p}.webp")))

    cols = 6
    rows = math.ceil(len(entries) / cols)
    thumb = 240
    pad = 14
    cap_h = 34
    cell_w = thumb + pad
    cell_h = thumb + cap_h + pad
    sheet_w = cols * cell_w + pad
    sheet_h = rows * cell_h + pad + 48

    canvas = Image.new("RGB", (sheet_w, sheet_h), (249, 247, 242))
    draw = ImageDraw.Draw(canvas)

    font_path = r"C:\Windows\Fonts\malgun.ttf"
    if os.path.exists(font_path):
        title_font = ImageFont.truetype(font_path, 22)
        cap_font = ImageFont.truetype(font_path, 13)
    else:
        title_font = ImageFont.load_default()
        cap_font = ImageFont.load_default()

    draw.text(
        (pad, 12),
        "BADA Phonics Decodable Books QA Sheet (12 Covers + 12 Sample Pages)",
        fill=(22, 48, 72),
        font=title_font,
    )

    for i, (_key, label, img_path) in enumerate(entries):
        r = i // cols
        c = i % cols
        x0 = pad + c * cell_w
        y0 = 50 + pad + r * cell_h
        if os.path.exists(img_path):
            im = Image.open(img_path).convert("RGB").resize((thumb, thumb), Image.Resampling.LANCZOS)
            canvas.paste(im, (x0, y0))
        else:
            draw.rectangle([x0, y0, x0 + thumb, y0 + thumb], fill=(225, 225, 225))
        draw.text((x0 + 2, y0 + thumb + 6), label[:32], fill=(40, 48, 60), font=cap_font)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path, format="PNG")
    print(f"[QA Sheet] Saved contact sheet to {out_path}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--qa-sheet", default=DEFAULT_QA_SHEET)
    parser.add_argument("--book", default="", help="Optional single book_id filter")
    parser.add_argument("--limit", type=int, default=0, help="Optional cap on pending images to generate (0 = all)")
    args = parser.parse_args()

    api_key = load_openai_key()
    if not api_key:
        print("ERROR: OPENAI_API_KEY is missing in environment or .env", file=sys.stderr)
        sys.exit(1)

    with open(DATA_JSON, "r", encoding="utf-8") as f:
        data = json.load(f)

    art_bible = data["series_art_bible"]
    char_sheet = data["character_sheet"]
    books = data["books"]

    tasks = []
    for book in books:
        bid = book["id"]
        if args.book and bid != args.book:
            continue
        char_names = book.get("characters", ["Popo"])

        # Cover
        cover_dest = os.path.join(OUT_DIR, f"{bid}_cover.webp")
        cover_chars = build_character_context(char_names, char_sheet, book["cover_prompt_en"])
        cover_prompt = (
            f"{art_bible} "
            f"Character guide: {cover_chars} "
            f"Book cover centerpiece scene (framed brightly with inviting storybook warmth, strictly zero text or title letters): "
            f"{book['cover_prompt_en']} "
            f"CRITICAL RULE: No words, no letters, no numbers, no logos, no speech bubbles anywhere."
        )
        tasks.append((f"{bid}_cover", cover_dest, cover_prompt))

        # 8 interior pages
        for page in book["pages"]:
            pidx = int(page["page_index"])
            p_dest = os.path.join(OUT_DIR, f"{bid}_p{pidx}.webp")
            p_chars = build_character_context(char_names, char_sheet, f"{page['en']} {page['prompt_en']}")
            p_prompt = (
                f"{art_bible} "
                f"Character guide: {p_chars} "
                f"Children's storybook scene illustrating \"{page['en']}\": {page['prompt_en']} "
                f"CRITICAL RULE: Strictly NO text, NO letters, NO numbers, NO speech bubbles, NO watermarks."
            )
            tasks.append((f"{bid}_p{pidx}", p_dest, p_prompt))

    todo = []
    for label, dest, prompt in tasks:
        if not args.force and os.path.exists(dest) and os.path.getsize(dest) > 4096:
            continue
        todo.append((label, dest, prompt))
    if args.limit and args.limit > 0:
        todo = todo[: args.limit]

    print(f"Total expected illustrations: {len(tasks)} | To generate now: {len(todo)}")

    lock = threading.Lock()
    stats = {"done": 0, "failed": 0}
    errors = []

    def worker(item):
        label, dest, prompt = item
        try:
            raw = call_openai_image(api_key, prompt)
            sz = save_resized_webp(raw, dest, 768)
            with lock:
                stats["done"] += 1
                print(f"[{stats['done']}/{len(todo)}] OK {label} ({sz} bytes)")
        except Exception as exc:
            with lock:
                stats["failed"] += 1
                msg = f"FAIL {label}: {exc}"
                errors.append(msg)
                print(msg, file=sys.stderr)

    if todo:
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, min(6, args.workers))) as ex:
            list(ex.map(worker, todo))

    existing_count = sum(1 for _l, d, _p in tasks if os.path.exists(d) and os.path.getsize(d) > 4096)
    print(f"Finished run. Existing valid files: {existing_count}/{len(tasks)} (newly done: {stats['done']}, failed: {stats['failed']})")

    if existing_count > 0 and not (args.limit and args.limit > 0):
        build_qa_contact_sheet(books, args.qa_sheet)

    if stats["failed"] > 0 or (not args.limit and existing_count < len(tasks)):
        print("Some illustrations failed or are missing:", file=sys.stderr)
        for e in errors[:10]:
            print(" -", e, file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
