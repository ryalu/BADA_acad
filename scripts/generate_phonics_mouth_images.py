#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Generate 27 clean, realistic teacher lower-face/mouth articulation photos for Phonics Steps 1-4
using OpenAI Images API (`gpt-image-2` -> `gpt-image-2.6-flare`),
resize to 512x512 WebP in `public/assets/phonics-mouths/mouth_<key>.webp`,
and generate a 6-column QA contact sheet for visual verification.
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
OUT_DIR = os.path.join(ROOT_DIR, "public", "assets", "phonics-mouths")
DEFAULT_QA_SHEET = (
    r"C:\Users\USER\.gemini\antigravity\brain\7439b9b1-bf45-4da8-b8d4-fa26cf0166a9"
    r"\scratch\phonics_mouths_contact_sheet.png"
)

STYLE_PREFIX = (
    "Clean, bright, warm educational close-up studio photograph showing the lower face "
    "(from just below the eyes/nose bridge down to the chin, with the mouth centered prominently) "
    "of the exact same friendly young Korean-American female English teacher with warm natural skin tone, "
    "minimal clear coral-pink lip balm, neat white teeth, against a soft clean pastel sky-white backdrop (#F0F9FF). "
    "Bright even softbox studio daylight, crisp sharp focus on lips, upper and lower teeth, and tongue position "
    "so a young child can easily copy the articulation shape. Straight-on front camera angle, friendly warm demeanor, "
    "strictly NO text, NO letters, NO phonetic symbols, NO arrows, NO watermarks, NO overlays, NO hands or fingers anywhere in frame."
)

MOUTH_SPECS = [
    (
        "s",
        "Front view articulating the /s/ sound: upper and lower front teeth gently closed edge-to-edge, "
        "lips softly drawn slightly back into a light natural smile clearly showing the closed front teeth line for a gentle hissing airflow.",
    ),
    (
        "a",
        "Front view articulating short vowel /ae/: mouth opened wide vertically and horizontally in a big bright open shape, "
        "jaw lowered clearly showing the front teeth and a low flat pink tongue resting on the floor of the mouth.",
    ),
    (
        "t",
        "Front view articulating /t/: mouth slightly parted showing upper front teeth with the pink tongue tip visibly lifted upward "
        "to touch the gum ridge right behind the upper front teeth, clear alveolar stop posture.",
    ),
    (
        "p",
        "Front view articulating /p/: upper and lower lips pressed cleanly and firmly together across the center in a gentle closed bilabial pop posture, "
        "relaxed cheeks ready to puff air outward.",
    ),
    (
        "i",
        "Front view articulating short vowel /ih/: lips relaxed and slightly opened in a small soft horizontal smile, "
        "upper and lower front teeth slightly parted, relaxed jaw and tongue sitting neutrally low inside.",
    ),
    (
        "n",
        "Front view articulating /n/: lips gently parted and relaxed, visibly showing the tip of the pink tongue "
        "pressed smoothly against the upper gum ridge just behind the upper front teeth.",
    ),
    (
        "m",
        "Front view articulating /m/: upper and lower lips softly and smoothly closed together in a warm, calm humming smile, "
        "no teeth visible, relaxed natural jaw.",
    ),
    (
        "d",
        "Front view articulating /d/: lips slightly parted showing clean upper teeth edges with the tongue tip pressed gently "
        "against the upper gum ridge right behind the upper teeth in a voiced tap posture.",
    ),
    (
        "g",
        "Front view articulating /g/: mouth comfortably opened with front teeth well parted, tongue tip resting low behind lower teeth "
        "while the back of the tongue subtly arches inside the open mouth.",
    ),
    (
        "o",
        "Front view articulating short /aw/ /o/: lips opened tall and rounded into a clear vertical open oval shape, "
        "jaw noticeably dropped and rounded like saying 'ah-oh' for a child to copy clearly.",
    ),
    (
        "k",
        "Front view articulating /k/: mouth opened medium-slightly with parted upper and lower teeth, relaxed corners of lips, "
        "tongue tip resting low behind lower front teeth while the back of the mouth opens slightly for a crisp /k/ burst.",
    ),
    (
        "e",
        "Front view articulating short /eh/: mouth moderately open in a medium relaxed horizontal smile, "
        "clean upper and lower teeth separated about one finger width with the middle of the tongue clearly visible.",
    ),
    (
        "u",
        "Front view articulating short /uh/: naturally relaxed medium-open mouth with neutral unrounded lips "
        "and softly dropped lower jaw in a completely effortless 'uh' posture.",
    ),
    (
        "r",
        "Front view articulating /r/: lips softly rounded and flared gently forward into a small rounded cup shape, "
        "mouth slightly open showing hints of teeth while the tongue curls softly back inside away from the front teeth.",
    ),
    (
        "h",
        "Front view articulating /h/: gently relaxed softly opened mouth as if breathing warm gentle air straight forward onto a mirror, "
        "relaxed lips and low tongue.",
    ),
    (
        "b",
        "Front view articulating /b/: upper and lower lips pressed together softly with gentle natural fullness "
        "ready for a bright voiced bilabial pop.",
    ),
    (
        "f",
        "Front view articulating /f/: clear unmistakable labiodental posture where the top front teeth gently rest directly on the inner edge "
        "of the soft lower lip with air space beside the teeth, slightly smiling cheerful angle.",
    ),
    (
        "l",
        "Front view articulating /l/: mouth comfortably open showing clean teeth and the pink tip of the tongue visibly raised "
        "touching the back ridge of the upper front teeth clearly so children can see the raised tongue tip.",
    ),
    (
        "j",
        "Front view articulating /j/ as in jet: lips pushed slightly forward in a soft square-rounded shape with front teeth close together "
        "and slightly parted center.",
    ),
    (
        "v",
        "Front view articulating /v/: top front teeth resting gently and clearly onto the middle of the soft lower lip in a bright voiced smile posture, "
        "distinct contact between upper teeth and lower lip.",
    ),
    (
        "w",
        "Front view articulating /w/: lips tightly rounded and puckered smoothly forward into a neat small circular 'O' opening, "
        "cheek muscles gently engaged like kissing or blowing a tiny bubble.",
    ),
    (
        "x",
        "Front view articulating /x/ (/ks/): front teeth nearly closed together and lips gently pulled outward into a crisp light smile.",
    ),
    (
        "y",
        "Front view articulating /y/: lips gently stretched wide sideways into a cheerful bright smile with teeth narrowly parted "
        "and tongue lifted gently near the front palate.",
    ),
    (
        "z",
        "Front view articulating /z/: front teeth lightly touching edge-to-edge with lips relaxed and slightly pulled into a lively smiling buzz shape.",
    ),
    (
        "sh",
        "Front view articulating /sh/: lips prominently rounded, flared, and pushed forward into a classic 'shhh' quiet rounded trumpet shape "
        "with front teeth barely parted inside.",
    ),
    (
        "ch",
        "Front view articulating /ch/: lips flared forward slightly in a crisp expressive pout with front teeth lightly parted for a train-like puff.",
    ),
    (
        "th",
        "Front view articulating /th/: mouth slightly parted showing the clean pink tip of the tongue clearly peeking forward softly right between "
        "the upper and lower front teeth, gentle friendly expression (never silly or exaggerated, clear educational articulation).",
    ),
]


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
    models = ["gpt-image-2", "gpt-image-2.6-flare"]
    errors = []

    for model in models:
        preferred = {
            "model": model,
            "prompt": prompt[:3800],
            "size": "1024x1024",
            "quality": "medium",
            "output_format": "webp",
            "output_compression": 88,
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
                errors.append(
                    f"HTTP {e.code} ({model}{' minimal' if use_minimal else ''}): {err_txt[:240]}"
                )
                if (
                    e.code == 400
                    and not use_minimal
                    and ("unknown_parameter" in err_txt or "invalid_value" in err_txt)
                    and any(
                        k in err_txt
                        for k in ("quality", "output_format", "output_compression")
                    )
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


def save_resized_webp(raw_bytes: bytes, dest_path: str, size_px: int = 512) -> int:
    img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
    img = img.resize((size_px, size_px), Image.Resampling.LANCZOS)
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    img.save(dest_path, format="WEBP", quality=85, method=6)
    return os.path.getsize(dest_path)


def build_qa_contact_sheet(out_path: str):
    cols = 6
    rows = math.ceil(len(MOUTH_SPECS) / cols)
    thumb = 210
    pad = 14
    cap_h = 30
    cell_w = thumb + pad
    cell_h = thumb + cap_h + pad
    sheet_w = cols * cell_w + pad
    sheet_h = rows * cell_h + pad + 48

    canvas = Image.new("RGB", (sheet_w, sheet_h), (244, 249, 253))
    draw = ImageDraw.Draw(canvas)

    font_path = r"C:\Windows\Fonts\malgun.ttf"
    if os.path.exists(font_path):
        title_font = ImageFont.truetype(font_path, 22)
        cap_font = ImageFont.truetype(font_path, 14)
    else:
        title_font = ImageFont.load_default()
        cap_font = ImageFont.load_default()

    draw.text(
        (pad, 12),
        "BADA Phonics Mouth Articulation QA Sheet (27 Shapes)",
        fill=(22, 48, 72),
        font=title_font,
    )

    for i, (key, _desc) in enumerate(MOUTH_SPECS):
        r = i // cols
        c = i % cols
        x0 = pad + c * cell_w
        y0 = 50 + pad + r * cell_h
        img_path = os.path.join(OUT_DIR, f"mouth_{key}.webp")
        if os.path.exists(img_path):
            im = Image.open(img_path).convert("RGB").resize((thumb, thumb), Image.Resampling.LANCZOS)
            canvas.paste(im, (x0, y0))
        else:
            draw.rectangle([x0, y0, x0 + thumb, y0 + thumb], fill=(225, 225, 225))
        draw.text((x0 + 4, y0 + thumb + 5), f"mouth_{key}", fill=(30, 41, 59), font=cap_font)

    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    canvas.save(out_path, format="PNG")
    print(f"[QA Sheet] Saved contact sheet to {out_path}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--only", default="", help="Comma-separated list of mouth keys (e.g. s,f,th)")
    parser.add_argument("--qa-sheet", default=DEFAULT_QA_SHEET)
    args = parser.parse_args()

    api_key = load_openai_key()
    if not api_key:
        print("ERROR: OPENAI_API_KEY is missing in environment or .env", file=sys.stderr)
        sys.exit(1)

    only_set = (
        {k.strip().lower() for k in args.only.split(",") if k.strip()}
        if args.only.strip()
        else None
    )

    todo = []
    for key, desc in MOUTH_SPECS:
        if only_set is not None and key not in only_set:
            continue
        dest = os.path.join(OUT_DIR, f"mouth_{key}.webp")
        if not args.force and os.path.exists(dest) and os.path.getsize(dest) > 4096:
            continue
        prompt = f"{STYLE_PREFIX} Articulation pose for phonics sound /{key}/: {desc}"
        todo.append((key, dest, prompt))

    print(
        f"[Phonics Mouths] Total specs={len(MOUTH_SPECS)} | Pending={len(todo)} | Workers={args.workers}"
    )

    if todo:
        lock = threading.Lock()
        done_count = 0
        failures = []

        def worker(item):
            nonlocal done_count
            key, dest, prompt = item
            try:
                raw = call_openai_image(api_key, prompt)
                sz = save_resized_webp(raw, dest, 512)
                with lock:
                    done_count += 1
                    print(f"  [{done_count}/{len(todo)}] mouth_{key}.webp ({sz // 1024} KB)")
            except Exception as exc:
                with lock:
                    done_count += 1
                    failures.append((key, str(exc)))
                    print(f"  [FAIL {done_count}/{len(todo)}] mouth_{key}: {exc}", file=sys.stderr)

        with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
            pool.map(worker, todo)

        if failures:
            print(f"[Phonics Mouths] Failed keys ({len(failures)}): {[f[0] for f in failures]}", file=sys.stderr)
            sys.exit(2)

    if args.qa_sheet:
        build_qa_contact_sheet(args.qa_sheet)

    existing = [
        k for k, _ in MOUTH_SPECS if os.path.exists(os.path.join(OUT_DIR, f"mouth_{k}.webp"))
    ]
    print(f"[Phonics Mouths] Complete: {len(existing)}/{len(MOUTH_SPECS)} files present.")


if __name__ == "__main__":
    main()
