"""Génère les passages bilingues intercalés de Jawāhir al-Maʿānī.

Script de corpus, hors exécution web : il aligne les flux continus arabe/français
avec de petits vecteurs multilingues puis une programmation dynamique monotone.
Le texte imprimé n'est pas modifié ; chaque JSON reçoit seulement une couche
`passages` destinée à la lecture rapprochée.

Prérequis locaux : numpy, onnxruntime, tokenizers, ainsi qu'un modèle ONNX et
son tokenizer. Les chemins peuvent être passés par JAMAH_ALIGN_MODEL et
JAMAH_ALIGN_TOKENIZER. Les valeurs par défaut correspondent au cache local
fastembed paraphrase-multilingual-MiniLM-L12-v2-onnx-Q déjà utilisé ici.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import pickle
import re
import sys
import time
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
CONTENT = ROOT / "apps/web/src/content/jawahir"
TMP = ROOT / "data/yawahir-al-maani/tmp"
REPORT = ROOT / "data/yawahir-al-maani/out/interleaving-report.json"
FIRST_PARALLEL_PAGE = 5
ALIGN_TARGET_AR = 180
PASSAGE_TARGET_AR = 260
BAND = 35
METHOD = "minilm-dtw-v1"

DEFAULT_MODEL = ROOT / "data/models/blobs/e2/e263cfb547c9f43aa41728b71eccef8a0537e3382a428876a065375677ca6a4a"
DEFAULT_TOKENIZER = ROOT / "data/models/blobs/18/18224073dc412458d77afb4874d1c2f159bf90441105531e2c7fb0765efe9df5"


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def load_pages() -> list[dict]:
    pages = []
    for path in sorted(CONTENT.glob("p*.json")):
        data = json.loads(path.read_text(encoding="utf-8"))
        data["_path"] = path
        data["_page"] = int(path.stem[1:])
        data["_ar_norm"] = norm(data.get("ar") or "")
        data["_fr_norm"] = norm(data.get("fr") or "")
        pages.append(data)
    return pages


def build_stream(pages: list[dict], key: str) -> tuple[str, dict[int, int]]:
    parts: list[str] = []
    bases: dict[int, int] = {}
    cursor = 0
    for page in pages:
        text = page[key]
        if page["_page"] < FIRST_PARALLEL_PAGE or not text:
            continue
        bases[page["_page"]] = cursor
        parts.append(text)
        cursor += len(text) + 1
    return " ".join(parts), bases


def chunk_text(text: str, target: int) -> list[tuple[int, int, str]]:
    out: list[tuple[int, int, str]] = []
    start = 0
    while start < len(text):
        ideal = start + target
        if ideal >= len(text) or len(text) - ideal < target * 0.45:
            end = len(text)
        else:
            lo = start + int(target * 0.82)
            hi = min(len(text), start + int(target * 1.18))
            positions = [lo + m.end() for m in re.finditer(r"\s+", text[lo:hi])]
            end = min(positions, key=lambda x: abs(x - ideal)) if positions else ideal
        out.append((start, end, text[start:end].strip()))
        start = end
    return out


class MiniLMEmbedder:
    def __init__(self, model: Path, tokenizer_path: Path) -> None:
        import onnxruntime as ort
        from tokenizers import Tokenizer

        self.session = ort.InferenceSession(str(model), providers=["CPUExecutionProvider"])
        self.tokenizer = Tokenizer.from_file(str(tokenizer_path))

    def embed(self, texts: list[str], batch: int = 32) -> np.ndarray:
        encoded = self.tokenizer.encode_batch(texts, add_special_tokens=True)
        maxlen = max(len(x.ids) for x in encoded)
        ids = np.array([x.ids + [0] * (maxlen - len(x.ids)) for x in encoded], dtype=np.int64)
        mask = np.array([x.attention_mask + [0] * (maxlen - len(x.attention_mask)) for x in encoded], dtype=np.int64)
        token_types = np.zeros_like(ids)
        output = []
        for start in range(0, len(ids), batch):
            ids_b = ids[start : start + batch]
            mask_b = mask[start : start + batch]
            hidden = self.session.run(
                None,
                {"input_ids": ids_b, "attention_mask": mask_b, "token_type_ids": token_types[start : start + batch]},
            )[0]
            pooled = (hidden * mask_b[:, :, None]).sum(1) / mask_b.sum(1)[:, None]
            output.append(pooled)
        embeddings = np.concatenate(output)
        embeddings /= np.linalg.norm(embeddings, axis=1, keepdims=True)
        return embeddings


def load_embeddings(ar_chunks, fr_chunks, cache: Path, model: Path, tokenizer_path: Path):
    fingerprint = hashlib.sha256((repr([(x[0], x[1]) for x in ar_chunks]) + repr([(x[0], x[1]) for x in fr_chunks])).encode()).hexdigest()
    if cache.exists():
        saved = pickle.loads(cache.read_bytes())
        if saved.get("fingerprint") == fingerprint:
            return saved["ar"], saved["fr"], True
    embedder = MiniLMEmbedder(model, tokenizer_path)
    start = time.time()
    ar_emb = embedder.embed([x[2] for x in ar_chunks])
    fr_emb = embedder.embed([x[2] for x in fr_chunks])
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_bytes(pickle.dumps({"fingerprint": fingerprint, "ar": ar_emb, "fr": fr_emb}))
    return ar_emb, fr_emb, False


def dtw_path(sim: np.ndarray, band: int = BAND):
    n, m = sim.shape
    dist = np.full((n + 1, m + 1), np.inf, dtype=np.float32)
    dist[0, 0] = 0
    pointer = np.zeros((n + 1, m + 1), dtype=np.int8)
    for i in range(1, n + 1):
        center = (i - 1) * (m - 1) / max(1, n - 1) + 1
        lo = max(1, int(center - band))
        hi = min(m, int(center + band) + 1)
        for j in range(lo, hi + 1):
            cost = 1 - float(sim[i - 1, j - 1])
            choices = (dist[i - 1, j - 1], dist[i - 1, j], dist[i, j - 1])
            best = int(np.argmin(choices))
            dist[i, j] = cost + choices[best]
            pointer[i, j] = best + 1
    i, j = n, m
    path = []
    while i or j:
        step = pointer[i, j]
        if step == 1:
            path.append((i - 1, j - 1, "d"))
            i -= 1
            j -= 1
        elif step == 2:
            path.append((i - 1, j - 1, "a"))
            i -= 1
        elif step == 3:
            path.append((i - 1, j - 1, "f"))
            j -= 1
        else:
            break
    path.reverse()
    return path, float(dist[n, m])


def median_smooth(values: np.ndarray, width: int = 9) -> np.ndarray:
    out = []
    for i in range(len(values)):
        lo = max(0, i - width // 2)
        hi = min(len(values), i + width // 2 + 1)
        out.append(float(np.median(values[lo:hi])))
    return np.array(out)


def make_mapper(path, ar_chunks, fr_chunks, ar_len: int, fr_len: int, ratio: float):
    by_ar: dict[int, list[int]] = {}
    for ar_i, fr_i, kind in path:
        if kind == "d":
            by_ar.setdefault(ar_i, []).append(fr_i)
    xs = [0.0]
    ys = [0.0]
    for ar_i in sorted(by_ar):
        fr_i = float(np.median(by_ar[ar_i]))
        xs.append((ar_chunks[ar_i][0] + ar_chunks[ar_i][1]) / 2)
        ys.append((fr_chunks[int(fr_i)][0] + fr_chunks[int(fr_i)][1]) / 2)
    xs.append(float(ar_len))
    ys.append(float(fr_len))
    x = np.array(xs)
    y = np.array(ys)
    # Un appariement aberrant isolé ne doit pas déplacer brutalement la frontière.
    delta = y - ratio * x
    if len(delta) > 4:
        delta[1:-1] = median_smooth(delta[1:-1])
    y = ratio * x + delta
    y[0] = 0
    y[-1] = fr_len
    y = np.maximum.accumulate(y)

    def mapper(position: float) -> float:
        return float(np.interp(position, x, y))

    return mapper


def split_arabic_passages(text: str, target: int = PASSAGE_TARGET_AR) -> list[tuple[int, int, str]]:
    out: list[tuple[int, int, str]] = []
    start = 0
    while start < len(text):
        ideal = start + target
        if len(text) - start <= target * 1.35:
            end = len(text)
        else:
            lo = start + int(target * 0.62)
            hi = min(len(text), start + int(target * 1.42))
            window = text[lo:hi]
            candidates = []
            for match in re.finditer(r"(?:\.{3}|…|[.;:؟?!»])\s*", window):
                end = lo + match.end()
                candidates.append((abs(end - ideal), end))
            for match in re.finditer(r"\s+", window):
     
                end = lo + match.end()
                candidates.append((abs(end - ideal) + 18, end))
            end = min(candidates)[1] if candidates else min(len(text), ideal)
        out.append((start, end, text[start:end].strip()))
        start = end
    if len(out) > 1 and len(out[-1][2]) < 95:
        start, end = out[-2][0], out[-1][1]
        out = out[:-2] + [(start, end, text[start:end].strip())]
    return out


def snap_french(text: str, position: float, radius: int = 180) -> int:
    pos = max(0, min(len(text), int(round(position))))
    if pos in (0, len(text)):
        return pos
    lo = max(0, pos - radius)
    hi = min(len(text), pos + radius)
    candidates = []
    for match in re.finditer(r"(?:\.{3}|…|[.;:?!»])\s+", text[lo:hi]):
        end = lo + match.end()
        candidates.append((abs(end - pos), end))
    for match in re.finditer(r"\s+", text[lo:hi]):
        end = lo + match.end()
        candidates.append((abs(end - pos) + 25, end))
    return min(candidates)[1] if candidates else pos


def generate() -> dict:
    pages = load_pages()
    ar_stream, ar_bases = build_stream(pages, "_ar_norm")
    fr_stream, _ = build_stream(pages, "_fr_norm")
    ratio = len(fr_stream) / len(ar_stream)
    ar_chunks = chunk_text(ar_stream, ALIGN_TARGET_AR)
    fr_chunks = chunk_text(fr_stream, round(ALIGN_TARGET_AR * ratio))

    model = Path(os.environ.get("JAMAH_ALIGN_MODEL", str(DEFAULT_MODEL)))
    tokenizer_path = Path(os.environ.get("JAMAH_ALIGN_TOKENIZER", str(DEFAULT_TOKENIZER)))
    cache = TMP / "interleaving-minilm-p5.pkl"
    ar_emb, fr_emb, cached = load_embeddings(ar_chunks, fr_chunks, cache, model, tokenizer_path)
    path, cost = dtw_path(ar_emb @ fr_emb.T)
    mapper = make_mapper(path, ar_chunks, fr_chunks, len(ar_stream), len(fr_stream), ratio)

    written = 0
    passage_count = 0
    lengths_ar = []
    lengths_fr = []
    for page in pages:
        number = page["_page"]
        arabic = page["_ar_norm"]
        if number < FIRST_PARALLEL_PAGE or not arabic:
            page.pop("passages", None)
            page.pop("passagesMethod", None)
        else:
            local = split_arabic_passages(arabic)
            base = ar_bases[number]
            positions = [snap_french(fr_stream, mapper(base))]
            for _, end, _ in local:
                # La dernière limite de page vise le séparateur qui est aussi le
                # point de départ de la page suivante : même position arabe, donc
                # même frontière française après fermeture sur la ponctuation.
                boundary = base + end + (1 if end == len(arabic) and base + end < len(ar_stream) else 0)
                positions.append(snap_french(fr_stream, mapper(boundary)))
            ordered = []
            for pos in positions:
                ordered.append(max(pos, ordered[-1] if ordered else 0))
            positions = ordered
            passages = []
            for i, (_, _, ar_text) in enumerate(local):
                fr_text = fr_stream[positions[i] : positions[i + 1]].strip()
                passages.append({"ar": ar_text, "fr": fr_text})
                lengths_ar.append(len(ar_text))
                lengths_fr.append(len(fr_text))
            page["passages"] = passages
            page["passagesMethod"] = METHOD
            passage_count += len(passages)
            written += 1
        data = {k: v for k, v in page.items() if not k.startswith("_")}
        page["_path"].write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    report = {
        "method": METHOD,
        "firstParallelPage": FIRST_PARALLEL_PAGE,
        "pagesWritten": written,
        "passages": passage_count,
        "alignmentChunks": {"ar": len(ar_chunks), "fr": len(fr_chunks)},
        "dtwMeanCost": round(cost / max(len(ar_chunks), len(fr_chunks)), 4),
        "diagonalSteps": sum(1 for _, _, kind in path if kind == "d"),
        "pathSteps": len(path),
        "embeddingsFromCache": cached,
        "passageChars": {
            "arMean": round(sum(lengths_ar) / len(lengths_ar), 1),
            "frMean": round(sum(lengths_fr) / len(lengths_fr), 1),
            "arMax": max(lengths_ar),
            "frMax": max(lengths_fr),
        },
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="affiche le rapport déjà produit sans réécrire les JSON")
    args = parser.parse_args()
    if args.dry_run and REPORT.exists():
        print(REPORT.read_text(encoding="utf-8"))
        return
    report = generate()
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
