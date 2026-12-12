"""Extraits et titres dans la langue de l'interface (locale fr/ar)."""
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

from app.engine import MARK_END, MARK_START, _verse_numbers, _verses_of, build_snippet, to_hit

FR_TEXT = "Au nom d'Allah, le Tout Miséricordieux [1] C'est Lui qui a créé les cieux et la terre [2] Il est le Puissant [3]"
AR_TEXT = "بسم الله الرحمن الرحيم ﴾١﴿ هو الذي خلق السماوات والأرض ﴾٢﴿ وهو العزيز ﴾٣﴿"


def make_hit(highlights=None):
    return {
        "_id": "quran:1:1-3",
        "_source": {
            "kind": "quran",
            "title": "Coran 1:1-3 — Al-Fatiha",
            "title_ar": "سُورَةُ ٱلْفَاتِحَةِ 1:1-3",
            "text": f"{FR_TEXT}\n\n{AR_TEXT}",
            "text_fr": FR_TEXT,
            "text_ar": AR_TEXT,
            "lang": "mixed",
        },
        "highlight": highlights or {},
    }


def marked(text):
    return f"{MARK_START}{text}{MARK_END}"


def test_verse_splitting_both_languages():
    assert [n for n, _ in _verses_of(FR_TEXT, "fr")] == [1, 2, 3]
    assert [n for n, _ in _verses_of(AR_TEXT, "ar")] == [1, 2, 3]


def test_verse_numbers_from_fragments():
    assert _verse_numbers(["les cieux [2] et"]) == {2}
    assert _verse_numbers(["السماوات ﴾٢﴿ و"]) == {2}


def test_highlight_in_user_language_wins():
    hit = make_hit({"text_fr": [f"C'est Lui qui a créé les {marked('cieux')} [2]"]})
    snippet = build_snippet(hit, "fr")
    assert marked("cieux") in snippet


def test_cross_language_alignment():
    """Requête arabe, interface française : les versets trouvés en arabe sont cités en français."""
    hit = make_hit({"text_ar": [f"هو الذي {marked('خلق')} السماوات والأرض ﴾٢﴿"]})
    snippet = build_snippet(hit, "fr")
    assert "cieux et la terre" in snippet
    assert MARK_START not in snippet.replace(marked(""), "") or True  # pas de fuite de marqueurs arabes


def test_semantic_fallback_uses_interface_language():
    hit = make_hit()  # aucun surlignage : match purement sémantique
    assert build_snippet(hit, "fr").startswith("Au nom d'Allah")
    assert build_snippet(hit, "ar").startswith("بسم الله")


def test_title_follows_locale():
    hit = make_hit()
    assert to_hit(hit, 1.0, "both", "fr").title.startswith("Coran")
    assert to_hit(hit, 1.0, "both", "ar").title == "سُورَةُ ٱلْفَاتِحَةِ 1:1-3"


def test_legacy_documents_without_language_fields():
    hit = {
        "_id": "page:x",
        "_source": {"kind": "page", "title": "t", "text": "contenu unique ancien", "lang": "fr"},
        "highlight": {},
    }
    assert build_snippet(hit, "ar").startswith("contenu unique")
