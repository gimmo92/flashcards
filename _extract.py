import json
import re
from openpyxl import load_workbook

wb = load_workbook(
    r"C:\Users\Gianmarco Basso\Desktop\flashcards\Lexique4.xlsx",
    read_only=True,
    data_only=True,
)
ws = wb["Lexique4"]

allowed = {
    "NOM",
    "VER",
    "ADJ",
    "ADV",
    "PRE",
    "CON",
    "PRO:per",
    "ART:def",
    "ART:ind",
    "ADJ:num",
}

word_ok = re.compile(r"^[a-zàâäæçéèêëïîôœùûüÿñæœ'-]+$", re.IGNORECASE)
garbage = {
    "la-la-la",
    "upas",
    "con",
    "vous-mêmes",
    "nous-mêmes",
    "nous-même",
    "vous-même",
    "est-ce que",
    "parce qu",
    "parce qu'",
    "déesse",
}

best = {}
for row in ws.iter_rows(min_row=2, values_only=True):
    mot, ipa, lemme, cgram = row[0], row[2], row[3], row[4]
    genre = row[6]
    freq_lemme = row[11]
    is_lem = row[13]
    if cgram not in allowed:
        continue
    if not isinstance(mot, str) or not isinstance(lemme, str):
        continue
    if is_lem != 1:
        continue
    word = mot.strip()
    low = word.lower()
    if low in garbage:
        continue
    if "'" in word or word.endswith("'"):
        continue
    if len(word) < 2 and low not in {"y"}:
        continue
    if not word_ok.match(word):
        continue
    if word.startswith("-") or word.endswith("-"):
        continue
    freq = freq_lemme if isinstance(freq_lemme, (int, float)) else 0
    key = (low, cgram)
    rec = {
        "fr": word,
        "pos": cgram,
        "genre": genre if genre in ("m", "f") else None,
        "ipa": ipa if isinstance(ipa, str) else None,
        "freq": freq,
    }
    prev = best.get(key)
    if prev is None or freq > prev["freq"]:
        best[key] = rec

# Keep one entry per surface form: prefer content POS if clash
by_form = {}
pos_rank = {
    "VER": 0,
    "NOM": 1,
    "ADJ": 2,
    "ADV": 3,
    "PRE": 4,
    "CON": 5,
    "PRO:per": 6,
    "ART:def": 7,
    "ART:ind": 8,
    "ADJ:num": 9,
}
for rec in best.values():
    key = rec["fr"].lower()
    prev = by_form.get(key)
    if prev is None:
        by_form[key] = rec
        continue
    # same word, different POS: keep the more frequent, then better POS
    if rec["freq"] > prev["freq"] * 1.15:
        by_form[key] = rec
    elif abs(rec["freq"] - prev["freq"]) / max(prev["freq"], 1) < 0.15:
        if pos_rank.get(rec["pos"], 99) < pos_rank.get(prev["pos"], 99):
            by_form[key] = rec

items = list(by_form.values())
items.sort(key=lambda x: -x["freq"])
print("clean unique", len(items))
print("freq>=20", sum(1 for x in items if x["freq"] >= 20))
print("freq>=10", sum(1 for x in items if x["freq"] >= 10))
print("freq>=5", sum(1 for x in items if x["freq"] >= 5))

# Keep a useful study set: top 1800 by frequency
out = []
for it in items[:1800]:
    out.append(
        {
            "fr": it["fr"],
            "pos": it["pos"],
            "genre": it["genre"],
            "ipa": it["ipa"],
            "freq": round(it["freq"], 3),
        }
    )

path = r"C:\Users\Gianmarco Basso\Desktop\flashcards\_top2500.json"
with open(path, "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, indent=2)
print("saved", len(out))
for it in out[:60]:
    print(f"{it['freq']:8.1f}  {it['pos']:8} {it['genre'] or '-'}  {it['fr']}")
wb.close()
