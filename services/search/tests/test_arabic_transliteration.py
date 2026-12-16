from indexing.arabic_transliteration import transliterate


def test_basic_vowels_shadda_and_article():
    assert transliterate("مُحَمَّدٌ قَرَأَ الْكِتَابَ") == "muhammadun qara'a al-kitaaba"


def test_long_vowels_and_silent_plural_alif():
    assert transliterate("بَلَغُوا فِي مُوسَى") == "balaghoo fee moosaa"


def test_tanwin_alif_is_not_a_long_vowel():
    assert transliterate("شَيْئًا رُشْدًا") == "shay'an rushdan"


def test_taa_marbuta_and_sun_letter_assimilation():
    assert transliterate("فَاتِحَةُ الْكِتَابِ الرَّحْمَنِ") == "faatihatu al-kitaabi ar-rahmani"


def test_prefixed_article_and_common_sentence():
    text = "وَأَمَّا التَّعْرِيفُ بِبَاطِنِ الْأُلُوهِيَّةِ فَهُوَ لِلْصِّدِّيقِينَ وَالْعَارِفِينَ"
    assert transliterate(text) == (
        "wa'ammaa at-ta'reefu bibaatini al-'uloohiyyati "
        "fahuwa lilssiddeeqeena wal-'aarifeena"
    )
