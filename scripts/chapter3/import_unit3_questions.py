#!/usr/bin/env python3
"""
Phase 11 hotfix 4 · 3단원 1~9층 문제 (.hwpx) → src/data/chapter3/unit3QuestionBank.generated.ts

Usage (from the repo root):
  python3 scripts/chapter3/import_unit3_questions.py <dir with 3단원_1층_문제.hwpx … 3단원_9층_문제.hwpx>

Reads each file's Contents/section0.xml paragraphs (UTF-8), splits on 「문제:」 (or a numbered "[O/X]" line), and
keeps every supplied prompt / choice / answer / 해설 unchanged. ① … ④ + 「정답: ②」 → multipleChoice,
「정답: ①, ②, ④」 → multipleSelect, (OX) / [O/X] → trueFalse, otherwise shortAnswer (main answer + its
「정답 인정」 forms). Prints the per-floor summary and every issue; a question that cannot be imported safely is
reported, never silently dropped or invented.
"""
import json, re, sys, unicodedata, zipfile, glob, os
import xml.etree.ElementTree as ET
CIRC = "①②③④⑤"
SRC_DIR = sys.argv[1] if len(sys.argv) > 1 else "."
OUT = "src/data/chapter3/unit3QuestionBank.generated.ts"

def floor_lines(n):
    path = [p for p in glob.glob(os.path.join(SRC_DIR, "*.hwpx")) if re.search(rf"3단원_{n}층", os.path.basename(p))]
    if not path: raise SystemExit(f"missing 3단원_{n}층 file")
    root = ET.fromstring(zipfile.ZipFile(path[0]).read("Contents/section0.xml"))
    out = []
    for p in root.iter():
        if p.tag.endswith("}p"):
            out.append("".join(x.text or "" for r in p if r.tag.endswith("}run") for x in r if x.tag.endswith("}t")))
    return [l.replace("\u00a0", " ").rstrip() for l in out]

def parse(n):
    lines = floor_lines(n)
    starts = [i for i, l in enumerate(lines) if l.startswith("문제:") or re.match(r"^\d+\.\s+\S.*\[O/X\]\s*$", l)]
    qs = []
    for k, s in enumerate(starts):
        e = starts[k + 1] if k + 1 < len(starts) else len(lines)
        block = list(lines[s:e])
        while block and (block[-1] == "" or re.match(r"^(\*\*)?\d+\.(\*\*)?$|^\d+번 \(교체\)$|^---$", block[-1])): block.pop()
        first = block[0]
        prompt = first[3:].strip() if first.startswith("문제:") else re.sub(r"^\d+\.\s+", "", first).strip()
        extra, opts, raw_ans, expl, mode = [], None, None, [], "prompt"
        for l in block[1:]:
            if l.startswith("정답:") or l.startswith("답:"): raw_ans = l.split(":", 1)[1].strip(); mode = "ans"; continue
            if l.startswith("해설:"): expl.append(l[3:].strip()); mode = "expl"; continue
            if l and l[0] in CIRC: opts = l; continue
            if mode == "expl" and l: expl.append(l.strip()); continue
            if mode == "prompt" and l: extra.append(l.strip()); continue
        qs.append({"floor": n, "num": k + 1, "prompt": prompt, "extra": extra, "optsRaw": opts, "ansRaw": raw_ans, "expl": " ".join(expl)})
    return qs

raw = [q for n in range(1, 10) for q in parse(n)]

CIRC = "①②③④⑤"
out, issues, notes = {n: [] for n in range(1, 10)}, [], []
def norm(s): return re.sub(r"[\s\W_]+", "", unicodedata.normalize("NFKC", s)).lower()
seen = {}
for q in raw:
    n, k = q["floor"], q["num"]
    qid = f"u3f{n}-q{k:02d}"
    prompt = q["prompt"].strip()
    expl = q["expl"].strip()
    ans = (q["ansRaw"] or "").strip()
    base = {"id": qid, "lessonId": f"unit3-floor-{n}", "tags": [f"unit3-floor-{n}"]}
    is_ox = prompt.startswith("(OX)") or prompt.endswith("[O/X]")
    if prompt.endswith("[O/X]"):
        prompt = "(OX) " + prompt[: -len("[O/X]")].strip(); notes.append(f"{n}층 {k}번: '[O/X]' 표기를 기존 형식 '(OX) …'로 바꿈")
    if q["extra"]: prompt = prompt + "\n" + "\n".join(q["extra"])
    if not expl: notes.append(f"{n}층 {k}번: 해설 없음(원문에 없음, 빈 해설로 가져옴)")
    if is_ox:
        if ans not in ("O", "X"): issues.append(f"{n}-{k} bad OX answer {ans}"); continue
        item = {**base, "type": "trueFalse", "prompt": prompt, "correctAnswer": ans == "O", "explanation": expl}
    elif q["optsRaw"]:
        parts = re.split(r"([①②③④⑤])", q["optsRaw"])
        opts = [parts[i + 1].strip() for i in range(1, len(parts) - 1, 2)]
        marks = [parts[i] for i in range(1, len(parts) - 1, 2)]
        if marks != list(CIRC[: len(marks)]) or len(opts) < 2 or any(not o for o in opts): issues.append(f"{n}-{k} options malformed {q['optsRaw']}"); continue
        if len(set(opts)) != len(opts): issues.append(f"{n}-{k} duplicate options"); continue
        picks = re.findall(r"[①②③④⑤]", ans)
        rest = re.sub(r"[①②③④⑤,\s]", "", ans)
        if not picks or rest: issues.append(f"{n}-{k} answer not option marks: {ans}"); continue
        idx = [CIRC.index(p) for p in picks]
        if any(i >= len(opts) for i in idx): issues.append(f"{n}-{k} answer index out of range"); continue
        if len(idx) == 1:
            item = {**base, "type": "multipleChoice", "prompt": prompt, "options": opts, "correctAnswer": opts[idx[0]], "explanation": expl}
        else:
            item = {**base, "type": "multipleSelect", "prompt": prompt, "options": opts, "correctAnswers": [opts[i] for i in idx], "explanation": expl}
    else:
        if not ans: issues.append(f"{n}-{k} no answer"); continue
        m = re.match(r"^(.*?)\s*\(\s*정답\s*인정\s*:\s*(.*?)\s*\)\s*$", ans)
        accepted = [ans]
        if m:
            main, alts = m.group(1).strip(), m.group(2).strip()
            sep = "/" if "/" in alts else ","
            accepted = [main] + [a.strip() for a in alts.split(sep) if a.strip()]
        if "(" in accepted[0] or ")" in accepted[0]: issues.append(f"{n}-{k} unparsed answer {ans}"); continue
        item = {**base, "type": "shortAnswer", "prompt": prompt, "acceptedAnswers": accepted, "explanation": expl}
    key = norm(prompt + json.dumps({k2: v for k2, v in item.items() if k2 in ("options", "correctAnswer", "correctAnswers", "acceptedAnswers")}, ensure_ascii=False))
    if key in seen: issues.append(f"{n}-{k} duplicate prompt of {seen[key]}"); continue
    seen[key] = f"{n}-{k}"
    out[n].append(item)
lines = ['import type { Question } from "../../types/question";', "",
 "/**", " * Unit 3 Floors 1–9 question banks (Phase 11 hotfix 4) — generated from the supplied 「3단원_N층_문제.hwpx」 files.",
 " * Do not edit by hand: questions, choices, answers and explanations are the supplied text (UTF-8). Ids are stable:",
 " * `u3f<floor>-q<number in the file>`. Each question carries its floor in `lessonId` / `tags` (\"unit3-floor-N\").",
 " * Short answers: the first accepted answer is the supplied 정답, the rest are its supplied 「정답 인정」 forms;",
 " * spacing and punctuation / symbols never matter (questionGrading.normalizeShortAnswer).", " */"]
for n in range(1, 10):
    lines.append(f"export const UNIT3_FLOOR{n}_QUESTION_BANK: readonly Question[] = [")
    for it in out[n]: lines.append("  " + json.dumps(it, ensure_ascii=False) + ",")
    lines.append("];")
lines.append("")
lines.append("export const UNIT3_QUESTION_BANKS: Readonly<Record<string, readonly Question[]>> = {")
for n in range(1, 10): lines.append(f'  "unit3-floor-{n}": UNIT3_FLOOR{n}_QUESTION_BANK,')
lines.append("};")
open(OUT, "w", encoding="utf-8").write("\n".join(lines) + "\n")
summary = {n: {"supplied": sum(1 for q in raw if q["floor"] == n), "imported": len(out[n]),
  "types": {t: sum(1 for i in out[n] if i["type"] == t) for t in ("multipleChoice", "multipleSelect", "trueFalse", "shortAnswer")}} for n in range(1, 10)}
print(json.dumps(summary, ensure_ascii=False)); print("ISSUES", issues); print("\n".join(notes))
