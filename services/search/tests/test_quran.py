"""Tests de la transformation Coran : passages continus, bismillah, couverture des versets."""

import re

from indexing.quran_documents import (
    MAX_CHARS,
    build_documents,
    clean_verse_texts,
    group_by_ruku,
    load_snapshot,
    passage_length,
    split_passage,
    strip_leading_bismillah,
)

BISMILLAH = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"


def verse(surah: int, ayah: int, arabic: str = "نص", french: str = "texte") -> dict:
    return {"surah": surah, "ayah": ayah, "arabic": arabic, "french": french}


def test_bismillah_retiree_au_debut_des_sourates():
    glued = BISMILLAH + " الٓمٓ"
    assert strip_leading_bismillah(glued, BISMILLAH, surah=2, ayah=1) == "الٓمٓ"


def test_bismillah_conservee_en_1_1():
    assert strip_leading_bismillah(BISMILLAH, BISMILLAH, surah=1, ayah=1) == BISMILLAH


def test_bismillah_non_touchee_milieu_de_sourate():
    glued = BISMILLAH + " نص"
    assert strip_leading_bismillah(glued, BISMILLAH, surah=2, ayah=50) == glued


def test_passage_court_non_subdivise():
    verses = [{"ayah": n, "arabic": "قصير", "french": "court"} for n in (1, 2, 3)]
    parts = split_passage(verses)
    assert len(parts) == 1
    assert [v["ayah"] for v in parts[0]] == [1, 2, 3]


def test_passage_long_subdivise_avec_reconvrement():
    verses = [{"ayah": n, "arabic": "x" * 300, "french": "y" * 300} for n in range(1, 20)]
    parts = split_passage(verses, max_chars=1500)
    assert len(parts) >= 2
    for part in parts:
        assert passage_length(part) <= 1500 + 610  # un verset peut faire basculer, recouvrement inclus
    # recouvrement : le dernier verset d'une partie ouvre la suivante
    for before, after in zip(parts, parts[1:]):
        assert after[0]["ayah"] <= before[-1]["ayah"]
    # continuité : aucun verset perdu
    covered = sorted({v["ayah"] for part in parts for v in part})
    assert covered == list(range(1, 20))


def test_marqueurs_de_versets_dans_le_texte():
    verses = [verse(2, 255), verse(2, 256)]
    cleaned = clean_verse_texts(verses, BISMILLAH)
    assert "﴾٢٥٥﴿" in cleaned[0]["arabic"]
    assert cleaned[0]["french"].endswith("[255]")


def test_instantane_complet():
    snapshot = load_snapshot()
    assert snapshot["verseCount"] == 6236
    assert len(snapshot["verses"]) == 6236
    assert all(v["arabic"] and v["french"] for v in snapshot["verses"])


def test_documents_couvrent_tout_le_coran():
    documents = build_documents(load_snapshot())
    assert len(documents) > 500  # passages, pas versets isolés

    ids = [doc["id"] for doc in documents]
    assert len(ids) == len(set(ids))

    # couverture complète : chaque verset 1..N de chaque sourate est dans une plage indexée
    coverage: dict[tuple[int, int], bool] = {}
    for doc in documents:
        span = re.search(r"versets:(\d+):(\d+)(?:-(\d+))?", "|".join(doc["refs"]))
        assert span, doc["id"]
        surah, first, last = int(span[1]), int(span[2]), int(span[3] or span[2])
        for ayah in range(first, last + 1):
            coverage[(surah, ayah)] = True
    assert len(coverage) == 6236

    # āyat al-kursī (2:255) est couverte par un passage
    assert coverage.get((2, 255)) is True


def test_documents_taille_raisonnable_et_metadonnees():
    documents = build_documents(load_snapshot())
    longest = max(len(doc["text"]) for doc in documents)
    assert longest < MAX_CHARS + 1500  # un verset long peut dépasser légèrement, jamais démesurément
    ayat_al_kursi = next(
        doc
        for doc in documents
        if re.search(r"versets:2:(\d+)-(\d+)", "|".join(doc["refs"]))
        and int(re.search(r"versets:2:(\d+)-(\d+)", "|".join(doc["refs"]))[1]) <= 255 <= int(re.search(r"versets:2:(\d+)-(\d+)", "|".join(doc["refs"]))[2])
    )
    assert ayat_al_kursi["kind"] == "quran"
    assert ayat_al_kursi["status"] == "published"
    assert ayat_al_kursi["lang"] == "mixed"
    assert "Al Baqarah" in ayat_al_kursi["title"]
    assert "sourate:2" in ayat_al_kursi["refs"]
    # la bismillah ne doit pas être collée au début d'Al-Baqara (verset 1 = Alif Lam Mim)
    baqara_opening = next(doc for doc in documents if doc["id"].startswith("quran:2:1"))
    french_block, arabic_block = baqara_opening["text"].split("\n\n")[:2]
    assert "بِسْمِ" not in arabic_block[:80]  # pas de bismillah collée
    assert "الٓمٓ" in arabic_block[:80]  # le verset Alif-Lâm-Mîm est bien là
    assert french_block.startswith("Alif")  # français en premier (qualité sémantique mesurée)


def test_groupes_ruku_dans_l_ordre():
    snapshot = load_snapshot()
    groups = group_by_ruku(snapshot["verses"])
    assert len(groups) == 556
    for group in groups:
        ayahs = [v["ayah"] for v in group]
        assert ayahs == sorted(ayahs)
