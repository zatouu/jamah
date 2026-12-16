"""Translittération latine simplifiée de l'arabe vocalisé.

Ce module est volontairement autonome : il sert à produire une aide de lecture
reproductible hors ligne, pas une translittération académique certifiée. Il tient
compte des groupes Unicode (lettre + signes combinants), des voyelles longues,
de la shadda, du tanwin, de la ة et de l'assimilation usuelle de l'article.
"""
from __future__ import annotations

import re
import unicodedata

FATHATAN = "\u064b"
DAMMATAN = "\u064c"
KASRATAN = "\u064d"
FATHA = "\u064e"
DAMMA = "\u064f"
KASRA = "\u0650"
SHADDA = "\u0651"
SUKUN = "\u0652"
DAGGER_ALIF = "\u0670"

VOWEL_MARKS = (FATHATAN, DAMMATAN, KASRATAN, FATHA, DAMMA, KASRA)
COMBINING_MARKS = set(VOWEL_MARKS + (SHADDA, SUKUN, DAGGER_ALIF))
ARABIC_LETTERS = set("ءاأإآؤئبةتثجحخدذرزسشصضطظعغفقكلمنهويىٱ")

CONSONANTS = {
    "ب": "b", "ت": "t", "ث": "th", "ج": "j", "ح": "h", "خ": "kh",
    "د": "d", "ذ": "dh", "ر": "r", "ز": "z", "س": "s", "ش": "sh",
    "ص": "s", "ض": "d", "ط": "t", "ظ": "z", "ع": "'", "غ": "gh",
    "ف": "f", "ق": "q", "ك": "k", "ل": "l", "م": "m", "ن": "n", "ه": "h", "و": "w", "ي": "y",
}
VOWELS = {FATHA: "a", DAMMA: "u", KASRA: "i", FATHATAN: "an", DAMMATAN: "un", KASRATAN: "in"}
SUN_LETTERS = set("تثدذرزسشصضطظلن")
WORD_RE = re.compile(r"[\u0621-\u063a\u0641-\u064a\u0671](?:[\u0621-\u063a\u0641-\u064a\u0671]|[\u064b-\u0652\u0670])*")


class Glyph:
    def __init__(self, char: str) -> None:
        self.char = char
        self.marks: list[str] = []

    def copy(self) -> "Glyph":
        other = Glyph(self.char)
        other.marks = list(self.marks)
        return other


def parse_glyphs(word: str) -> list[Glyph]:
    glyphs: list[Glyph] = []
    for char in unicodedata.normalize("NFC", word):
        if char in ARABIC_LETTERS:
            glyphs.append(Glyph(char))
        elif char in COMBINING_MARKS and glyphs:
            glyphs[-1].marks.append(char)
    return glyphs


def vowel(glyph: Glyph) -> tuple[str | None, str | None]:
    for mark in VOWEL_MARKS:
        if mark in glyph.marks:
            return VOWELS[mark], mark
    return None, None


def append(out: list[str], text: str) -> None:
    out.extend(text)


def lengthen(out: list[str], value: str) -> None:
    # La voyelle courte qui précède devient la longue correspondante.
    if out and out[-1] in "aui":
        out[-1:] = list(value)
    else:
        append(out, value)


def consonant_with_shadda(base: str, shadda: bool) -> str:
    # Pour les digrammes (sh, th, kh...), répéter le digramme reste plus lisible
    # qu'une duplication artificielle de leur dernière lettre.
    return base + base if shadda else base


def transliterate_glyphs(source: list[Glyph]) -> str:
    glyphs = [glyph.copy() for glyph in source]
    out: list[str] = []

    # Préfixes graphiquement soudés à l'article : والكتاب -> wal-kitaab.
    prefix = ""
    if len(glyphs) > 4 and glyphs[0].char in "وفبلك":
        first_vowel, _ = vowel(glyphs[0])
        if first_vowel and glyphs[1].char in "اٱ" and glyphs[2].char == "ل":
            prefix = consonant_with_shadda(CONSONANTS[glyphs[0].char], SHADDA in glyphs[0].marks) + first_vowel
            glyphs = glyphs[1:]
            # L'alif de wasl de l'article s'élide après la voyelle du préfixe.

    start = 0
    article = ""
    if len(glyphs) > 2 and glyphs[0].char in "اٱ" and glyphs[0].marks == [] and glyphs[1].char == "ل":
        third = glyphs[2]
        if third.char in SUN_LETTERS and SHADDA in third.marks:
            base = CONSONANTS.get(third.char, third.char)
            article = "a" + base + "-"
            third.marks = [mark for mark in third.marks if mark != SHADDA]
        else:
            article = "al-"
        start = 2

    if prefix:
        if article.startswith("al-"):
            append(out, prefix + "l-" + article[3:])
        elif article.startswith("a") and len(article) > 1:
            append(out, prefix + article[1:])
        else:
            append(out, prefix)
    elif article:
        append(out, article)

    i = start
    while i < len(glyphs):
        glyph = glyphs[i]
        char = glyph.char
        marks = glyph.marks
        value, vowel_mark = vowel(glyph)
        shadda = SHADDA in marks
        previous = glyphs[i - 1] if i else None
        previous_value, previous_vowel_mark = vowel(previous) if previous else (None, None)
        is_last = i == len(glyphs) - 1

        if char in "اٱ":
            is_tanwin_alif = previous_vowel_mark == FATHATAN
            is_plural_alif = previous is not None and previous.char == "و" and is_last and not value
            if is_tanwin_alif or is_plural_alif:
                pass
            elif not value and previous_vowel_mark == FATHA:
                lengthen(out, "aa")
            elif not value and i == 0:
                # Alif de wasl initial hors article : voyelle d'appui simple.
                nxt = glyphs[i + 1] if i + 1 < len(glyphs) else None
                append(out, "i" if nxt is not None and SUKUN in nxt.marks else "a")
            elif not value:
                # Alif orthographique non consonantique déjà représenté par le contexte.
                pass
            else:
                append(out, value)
        elif char == "آ":
            append(out, "aa" if i == 0 else "'aa")
        elif char in "أإ":
            if i == 0:
                append(out, value or ("i" if char == "إ" else "a"))
            else:
                append(out, "'" + (value or ""))
            if shadda:
                append(out, "'")
        elif char in "ؤئء":
            append(out, "'" + (value or ""))
            if shadda:
                append(out, "'")
        elif char == "و":
            if not value and SUKUN not in marks and previous_vowel_mark == DAMMA:
                lengthen(out, "oo")
            else:
                append(out, consonant_with_shadda("w", shadda) + (value or ""))
        elif char == "ي":
            if not value and SUKUN not in marks and previous_vowel_mark == KASRA:
                lengthen(out, "ee")
            else:
                append(out, consonant_with_shadda("y", shadda) + (value or ""))
        elif char == "ى":
            if not value and previous_vowel_mark == FATHA:
                lengthen(out, "aa")
            elif not value:
                append(out, "aa")
            else:
                append(out, "y" + value)
        else:
            if char == "ة":
                base = "t" if value else "h"
            else:
                base = CONSONANTS.get(char, char)
            append(out, consonant_with_shadda(base, shadda) + (value or ""))

        if DAGGER_ALIF in marks:
            lengthen(out, "aa")
        i += 1

    return "".join(out)


def transliterate_word(word: str) -> str:
    return transliterate_glyphs(parse_glyphs(word))


ARABIC_PUNCTUATION = str.maketrans({
    "،": ",", "؛": ";", "؟": "?",
    "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
    "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
})


def transliterate(text: str) -> str:
    """Translittère les mots arabes vocalisés en conservant espaces et structure."""
    return WORD_RE.sub(lambda match: transliterate_word(match.group(0)), text).translate(ARABIC_PUNCTUATION)
