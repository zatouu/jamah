"""Tests du re-ranking cross-encodeur dans le moteur de recherche."""

import asyncio

from app.engine import SearchEngine, SearchFilters


class FakeReranker:
    """Reranker factice : favorise le passage dont le titre contient preferred."""

    def __init__(self, preferred: str):
        self.preferred = preferred
        self.calls: list[list[tuple[str, str]]] = []

    def score_pairs(self, pairs: list[tuple[str, str]]) -> list[float]:
        self.calls.append(pairs)
        return [10.0 if self.preferred in document else 0.01 for _, document in pairs]


class FakeES:
    def __init__(self, docs: list[dict]):
        self._docs = docs

    async def search(self, index, query=None, highlight=None, size=0, knn=None, source_excludes=None, **kwargs):
        hits = [
            {
                "_id": doc["id"],
                "_score": 1.0,
                "_source": {"title": doc["title"], "text": doc["text"], "kind": "quran", "lang": "mixed", "status": "published"},
                "highlight": {},
            }
            for doc in self._docs
        ]
        return {"hits": {"hits": hits}}


def doc(doc_id: str, title: str, text: str) -> dict:
    return {"id": doc_id, "title": title, "text": text}


def test_rerank_reordonne_les_premiers_candidats():
    docs = [
        doc("quran:1:1-7", "Coran 1:1-7 — Al Fatiha", "passage un"),
        doc("quran:17:23-30", "Coran 17:23-30 — Al Isra", "passage parents"),
        doc("quran:2:1-5", "Coran 2:1-5 — Al Baqarah", "passage trois"),
    ]
    reranker = FakeReranker(preferred="17:23-30")
    engine = SearchEngine(FakeES(docs), "test", None, 0.5, reranker, rerank_top_n=3)  # type: ignore[arg-type]

    response = asyncio.run(engine.search("parents", SearchFilters(), 3))  # type: ignore[arg-type]

    assert response.hits[0].id == "quran:17:23-30"
    assert len(reranker.calls) == 1
    assert len(reranker.calls[0]) == 3


def test_sans_reranker_ordre_inchange():
    docs = [
        doc("quran:1:1-7", "Coran 1:1-7 — Al Fatiha", "passage un"),
        doc("quran:17:23-30", "Coran 17:23-30 — Al Isra", "passage parents"),
    ]
    engine = SearchEngine(FakeES(docs), "test", None, 0.5, None, 12)  # type: ignore[arg-type]

    response = asyncio.run(engine.search("parents", SearchFilters(), 2))  # type: ignore[arg-type]

    assert response.hits[0].id == "quran:1:1-7"
