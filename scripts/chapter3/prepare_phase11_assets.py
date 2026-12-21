#!/usr/bin/env python3
"""Phase 11 (Unit 3 Floor 10) asset preparation.

    python3 -I scripts/chapter3/prepare_phase11_assets.py <phase11-dir> <unzipped-nested-dir> <repo-public-assets> [<armless-frames-dir>]

<phase11-dir>    : the unzipped phase11.zip (top level + inner phase11/ folder)
<unzipped-nested>: every nested ZIP unzipped into its own folder (see the Phase 11 report), plus the PixelFX kit
                   with Giant_Barrier_Break rendered by barrier-break.mjs.

What it does (nothing is redrawn — frames are only copied, re-packed or scaled by an exact factor):
  * map layers / standings / props: copied as-is.
  * sprite sheets wider or taller than 4096 px are re-packed into pages of at most 4096 x 4096, frame order and
    frame size kept, with a `<name>.pages.json` (pages, cols, rows, frame size, fps, pivot, events).
  * boss sheets use the supplied @0.5x sets (HistoryDevourer_Idle@0.5x) or an exact 0.5x Lanczos resize of the
    full-size sheets (HistoryDevourer_ArmSweep Back / Front, 1425x1169 -> 713x585, pivot x0.5).
  * Blue_White_Beam clips (1920x1080 on a 4 px pixel grid) are reduced 4:1 by sampling the grid (lossless):
    480 x 270 per frame.
  * audio: BGM WAVs copied; supplied SFX copied.
"""
import json
import os
import shutil
import sys

from PIL import Image

Image.MAX_IMAGE_PIXELS = None
SRC, NEST, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
# optional: frames rendered by scripts/chapter3/render_devourer_armless.mjs (no-armL_00..47.png, no-armR_…)
ARMLESS = sys.argv[4] if len(sys.argv) > 4 else None
# Phase 11 hotfix 1: the replacement BossField ground (supplied as BossField_ground, 1672 x 941 RGBA)
GROUND = sys.argv[5] if len(sys.argv) > 5 else None
F10 = os.path.join(OUT, "chapter3", "floor10")
MAXPX = 4096


def mk(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    return path


def copy(src, dst):
    shutil.copyfile(src, mk(os.path.join(F10, dst)))


def inner(name):
    return os.path.join(SRC, "phase11", name)


def top(name):
    return os.path.join(SRC, name)


def frames_from_grid(sheet, fw, fh, cols, count):
    return [sheet.crop(((i % cols) * fw, (i // cols) * fh, (i % cols) * fw + fw, (i // cols) * fh + fh)) for i in range(count)]


def frames_from_json(json_path):
    meta = json.load(open(json_path))
    sheet = Image.open(os.path.join(os.path.dirname(json_path), meta["meta"]["image"])).convert("RGBA")
    out = []
    for f in meta["frames"]:
        r = f["frame"]
        out.append(sheet.crop((r["x"], r["y"], r["x"] + r["w"], r["y"] + r["h"])))
    return out, meta["meta"]


def pack(frames, dst_base, info):
    """Packs equal-size frames into pages <= 4096 px, row-major; writes PNG pages and <dst_base>.pages.json."""
    fw, fh = frames[0].size
    cols = max(1, min(len(frames), MAXPX // fw))
    rows_max = max(1, MAXPX // fh)
    per_page = cols * rows_max
    pages = []
    for p in range(0, len(frames), per_page):
        chunk = frames[p:p + per_page]
        rows = (len(chunk) + cols - 1) // cols
        page_cols = cols if len(frames) > cols else len(chunk)
        img = Image.new("RGBA", (page_cols * fw, rows * fh), (0, 0, 0, 0))
        for i, fr in enumerate(chunk):
            img.paste(fr, ((i % page_cols) * fw, (i // page_cols) * fh))
        name = f"{os.path.basename(dst_base)}{'' if len(frames) <= per_page else '-p' + str(len(pages) + 1)}.png"
        img.save(mk(os.path.join(F10, os.path.dirname(dst_base), name)), compress_level=9)
        pages.append({"image": name, "cols": page_cols, "rows": rows, "frames": len(chunk)})
    data = {"frameW": fw, "frameH": fh, "frames": len(frames), "pages": pages, **info}
    with open(mk(os.path.join(F10, dst_base + ".pages.json")), "w") as fh_:
        json.dump(data, fh_, ensure_ascii=False, indent=1)
    return data


def half(img):
    return img.resize(((img.width + 1) // 2, (img.height + 1) // 2), Image.LANCZOS)


manifest = {}

# ------------------------------------------------------------------ maps
MAPS = {
    "maps/final/sky.png": inner("Final_Sky.png"),
    "maps/final/far.png": inner("Final_Background_Far.png"),
    "maps/final/mid.png": inner("Final_Background_Mid.png"),
    "maps/final/ground.png": inner("Final_Ground.png"),
    "maps/final/foreground.png": inner("Final_Foreground.png"),
    "maps/bossfield/sky.png": inner("BossFied_Sky .png"),
    "maps/bossfield/far.png": inner("BossFied_Background_Far .png"),
    "maps/bossfield/mid.png": inner("BossField_Background_Mid.png"),
    "maps/bossfield/ground.png": GROUND or inner("BossField_ground.png"),
    "maps/museum/background.png": top("Museum_background.png"),
    "maps/museum/ground.png": top("Museum_ground.png"),
    "maps/school/background.png": top("School_Background.png"),
    "maps/school/foreground.png": top("School_Foreground.png"),
    "maps/school/ground.png": top("School_Ground.png"),
    "maps/military/sky.png": top("Military_Sky .png"),
    "maps/military/background.png": top("Military_Background.png"),
    "maps/military/foreground.png": top("Military_Foreground.png"),
    "maps/military/ground.png": top("Military_Ground.png"),
    "maps/office/background.png": top("Office_Background.png"),
    "maps/office/foreground.png": top("Office_foreground.png"),
    "maps/office/ground.png": top("Office_ground.png"),
    "maps/cinema/sky.png": top("Epilogue_Cinema_Sky.png"),
    "maps/cinema/background.png": top("Epilogue_Cinema_BackGround.png"),
    "maps/cinema/ground.png": top("Epilogue_Cinema_Ground.png"),
    "maps/cinema/foreground.png": top("Epilogue_Cinema_ForeGround.png"),
    "maps/epilogue-hq/sky.png": top("Epilogue_HQ_Sky.png"),
    "maps/epilogue-hq/background.png": top("Epilogue_HQ_Background.png"),
    "maps/epilogue-hq/ground.png": top("Epilogue_HQ_Ground.png"),
    "maps/epilogue-hq/foreground.png": top("Epilogue_HQ_Foreground.png"),
}
STANDINGS = {
    "standings/silent-shadow-bright.png": inner("Silent_Shadow_Bright_Standing.png"),
    "standings/hwayeon-curator.png": top("Hwayeon_Curator_Standing.png"),
    "standings/jeonghun-teacher.png": top("Jeonghun_Teacher_Standing.png"),
    "standings/haeseong-instructor.png": top("Haeseong_Military_Instructor_Standing.png"),
    "standings/museum-visitor-01.png": top("Museum_Visitor_01.png"),
    "standings/student-01.png": top("Student_01.png"),
    "standings/cadet-01.png": top("Cadet_01.png"),
    "standings/aron-documents.png": top("Aron_Documents_Standing.png"),
    "standings/kapp-commander.png": top("Kapp_Commander_Standing.png"),
    "standings/kaiden-travel.png": top("Kaiden_Travel_Standing.png"),
    "standings/deneb-travel.png": top("Deneb_Travel_Standing.png"),
}
for dst, src in {**MAPS, **STANDINGS}.items():
    copy(src, dst)
    im = Image.open(src)
    manifest[dst] = {"w": im.width, "h": im.height}
    if dst.startswith("standings/"):
        bbox = im.convert("RGBA").getchannel("A").point(lambda a: 255 if a > 24 else 0).getbbox()
        manifest[dst]["bbox"] = bbox

# ------------------------------------------------------------------ party (back view) sheets
PARTY = {"aron": "aron", "kaiden": "kaiden", "luna": "Luna", "kapp": "kapp", "theo": "theo", "deneb": "deneb"}
for pid, stem in PARTY.items():
    for kind in ("idle", "skill"):
        src = inner(f"{stem}_{kind}_final.png")
        im = Image.open(src).convert("RGBA")
        fh = im.height
        n = im.width // fh
        frs = [im.crop((i * fh, 0, i * fh + fh, fh)) for i in range(n)]
        a0 = frs[0].getchannel("A").point(lambda a: 255 if a > 40 else 0)
        b0 = a0.getbbox()
        # head centre: the visible pixels of the top 12 % of the body on frame 1 (weapons / capes do not move it)
        head = a0.crop((0, b0[1], fh, b0[1] + max(1, int((b0[3] - b0[1]) * 0.12)))).getbbox()
        # Phase 11 hotfix 2: idle and skill are aligned on frame 1's feet (lowest visible row) and head centre, and the
        # skill sheet is scaled so its frame-1 body (visible height, both are the standing ready pose) is the idle's
        # body height — the sheets are not drawn at the same pixel density (Theo's 362 px skill frames are ~19 %
        # smaller), so the frame size cannot be the reference.
        body = b0[3] - b0[1]
        idle_body = manifest[f"party/{pid}-idle"]["bodyH"] if kind == "skill" else body
        manifest[f"party/{pid}-{kind}"] = pack(frs, f"party/{pid}-{kind}", {
            "fps": 8 if kind == "idle" else 12, "loop": kind == "idle",
            "foot": b0[3], "cx": (head[0] + head[2]) / 2, "bodyH": body, "displayScale": round(idle_body / body, 4)})

# ------------------------------------------------------------------ boss
KIT = os.path.join(NEST, "AdventureAcademy_pixelfx_kit", "Assets", "Art")
boss_dir = os.path.join(KIT, "Bosses", "HistoryDevourer", "Generated")
fr, meta = frames_from_json(os.path.join(boss_dir, "HistoryDevourer_Idle@0.5x.json"))
px = meta["pixelfx"]
manifest["boss/clawed-idle"] = pack(fr, "boss/clawed-idle", {"fps": px["fps"], "loop": True, "pivot": px["pivot"], "halo": px["halo"]})
shutil.copyfile(os.path.join(boss_dir, "HistoryDevourer_Halo@0.5x.png"), mk(os.path.join(F10, "boss", "clawed-halo.png")))
for side in ("Back", "Front"):
    full, m = frames_from_json(os.path.join(NEST, "HistoryDevourer_ArmSweep_fullsize_sheets", f"HistoryDevourer_ArmSweep_{side}.json"))
    p = m["pixelfx"]
    halved = [half(f) for f in full]
    manifest[f"boss/armsweep-{side.lower()}"] = pack(halved, f"boss/armsweep-{side.lower()}", {
        "fps": p["fps"], "loop": False, "pivot": [p["pivot"][0] / 2, p["pivot"][1] / 2], "hitFrame": p["hitFrame"],
        "frameTags": m.get("frameTags"), "replaces": p.get("replaces"), "sorting": p.get("sorting")})

if ARMLESS:
    # the idle without its left / right arm (same frames, same pivot): shown while HistoryDevourer_ArmSweep (or its
    # mirror) draws that arm, so the swept arm never appears twice
    for side in ("L", "R"):
        frs = [Image.open(os.path.join(ARMLESS, f"no-arm{side}_{i:02d}.png")).convert("RGBA") for i in range(48)]
        manifest[f"boss/clawed-idle-no-arm{side}"] = pack(frs, f"boss/clawed-idle-no-arm{side}", {"fps": 12, "loop": True, "pivot": [355, 196.5]})

HOOD = os.path.join(NEST, "History_Devourer_Idle", "History_Devourer_Idle")
anchor = json.load(open(os.path.join(HOOD, "history_devourer_idle_anchor.json")))
sheet = Image.open(os.path.join(HOOD, "history_devourer_idle_sheet_half_6x6.png")).convert("RGBA")
fr = frames_from_grid(sheet, 581, 733, 6, 36)
manifest["boss/hooded-idle"] = pack(fr, "boss/hooded-idle", {"fps": 12, "loop": True, "pivot": anchor["body_idle"]["body_anchor_eye_half"],
                                                             "halo": {"size": [737 / 2, 737 / 2], "topLeftInFrame": [126, 8.5], "center": [184.25, 184.25], "periodSeconds": 16}})
halo = Image.open(os.path.join(HOOD, "history_devourer_halo.png"))
half(halo).save(mk(os.path.join(F10, "boss", "hooded-halo.png")))

# ------------------------------------------------------------------ VFX sheets (as supplied, re-packed when > 4096)
def vfx(json_path, dst, extra=None):
    fr, m = frames_from_json(json_path)
    p = m.get("pixelfx", {})
    info = {"fps": p.get("fps", 24), "loop": p.get("loop", False), "pivot": p.get("pivot")}
    for k in ("hitFrame", "sfxFrame", "sfxFrames", "events", "impacts", "markers", "eye", "cut", "bursts", "peakFrame", "holdLastFrame", "options"):
        if k in p:
            info[k] = p[k]
    if m.get("frameTags"):
        info["frameTags"] = m["frameTags"]
    info.update(extra or {})
    manifest[dst] = pack(fr, dst, info)


V = NEST
vfx(os.path.join(V, "Violet_Claw_Sweep/Violet_Claw_Sweep/sheets/Violet_Claw_Sweep_Trail.json"), "vfx/claw-trail")
vfx(os.path.join(V, "Violet_Claw_Sweep/Violet_Claw_Sweep/sheets/Violet_Claw_Sweep_Hand.json"), "vfx/claw-hand")
for layer in ("CircleBack", "Debris", "CircleFront", "Ground"):
    vfx(os.path.join(V, f"Violet_Debrisfall/Violet_Debrisfall/sheets/Violet_Debrisfall_{layer}.json"), f"vfx/debris-{layer.lower()}")
vfx(os.path.join(V, "Violet_Eye_Beam_Charge/Violet_Eye_Beam_Charge/sheets/Violet_Eye_Beam_Charge@0.5x.json"), "vfx/eye-charge")
vfx(os.path.join(V, "Violet_Eye_Beam_Sweep_Burst/Violet_Eye_Beam_Sweep_Burst/sheets/Violet_Eye_Beam_Sweep_Burst.json"), "vfx/eye-sweep")
GB = os.path.join(KIT, "VFX", "GiantBarrier", "Generated")
for n in ("Start", "Loop", "Break"):
    vfx(os.path.join(GB, f"Giant_Barrier_{n}.json"), f"vfx/barrier-{n.lower()}")
SK = {
    "aron": ("_AronSkill_Eagle_Cross_Dive/Eagle_Cross_Dive/sheets/Eagle_Cross_Dive.json", None),
    "kapp": ("_KappSkill_Sword_Swing_Hit/Sword_Swing_Hit/sheets/Sword_Swing_Hit.json", None),
    "kaiden": ("_KaidenSkill_Sword_Thrust_Hit/Sword_Thrust_Hit/sheets/Sword_Thrust_Hit.json", None),
    "luna": ("_LunaSkill_Small_Cannon_Hit/Small_Cannon_Hit/sheets/Small_Cannon_Hit.json", None),
    "theo": ("_TheoSkill_Ice_Magic_Hit/Ice_Magic_Hit/sheets/Ice_Magic_Hit.json", None),
    "deneb": ("_DenebSkill2_Light_Magic_Hit/Light_Magic_Hit/sheets/Light_Magic_Hit.json", None),
}
for pid, (rel, _) in SK.items():
    vfx(os.path.join(V, rel), f"vfx/skill-{pid}")
vfx(os.path.join(V, "_DenebSkillCast_Magic_Circle_Cast/Magic_Circle_Cast/sheets/Magic_Circle_Cast.json"), "vfx/deneb-cast")

# Blue_White_Beam: 1920x1080 on a 4 px grid -> 480x270 (exact)
BB = os.path.join(V, "Blue_White_Beam_Clips_assets", "Blue_White_Beam_Clips")
for clip, n in (("Start", 12), ("Loop", 24), ("End", 12)):
    frs = [Image.open(os.path.join(BB, clip, "frames", f"Blue_White_Beam_{clip}_{i:02d}.png")).convert("RGBA") for i in range(1, n + 1)]
    frs = [f.resize((f.width // 4, f.height // 4), Image.NEAREST) for f in frs]
    manifest[f"vfx/blue-beam-{clip.lower()}"] = pack(frs, f"vfx/blue-beam-{clip.lower()}", {
        "fps": 24, "loop": clip == "Loop", "hitPoint": [240, 135], "hitPointNote": "1920x1080 hit point (960, 540) at 1/4", "pixelGrid": 1, "hitSfxFrame": 6 if clip == "Start" else None})

with open(mk(os.path.join(F10, "phase11-asset-manifest.json")), "w") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=1)
print("ok", len(manifest))
