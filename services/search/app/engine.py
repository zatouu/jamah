"""Recherche hybride : mot à mot (BM25, tolérant aux fautes) + sémantique (kNN), fusionnées par RRF."""

import asyncio
import re
from dataclasses import dataclass
from typing import Any

from elasticsearch import AsyncElasticsearch

from .embeddings import Embedder
from .fusion import reciprocal_rank_fusion
from .index_schema import INDEX_SETTINGS, index_mappings
from .models import Hit, IndexDocument, IndexReport, SearchResponse
from .rerank import Reranker

MARK_START = "\ue000"
MARK_END = "\ue001"
SNIPPET_LENGTH = 220
_TEXT_FIELDS = ["title^3", "title.ar^3", "title.fr^3", "title_ar^3", "title_en^3", "text", "text.ar", "text.fr", "text_tr", "text_en"]
_PHRASE_FIELDS = ["title^3", "text"]

HIGHLIGHT: dict[str, Any] = {
    "pre_tags": [MARK_START],
    "post_tags": [MARK_END],
    "require_field_match": False,
    "fields": {
        "text": {"fragment_size": 180, "number_of_fragments": 2},
        "text.ar": {"fragment_size": 180, "number_of_fragments": 2},
        "text.fr": {"fragment_size": 180, "number_of_fragments": 2},
        "text_fr": {"fragment_size": 320, "number_of_fragments": 2},
        "text_ar": {"fragment_size": 320, "number_of_fragments": 2},
        "text_en": {"fragment_size": 320, "number_of_fragments": 2},
    },
}


@dataclass(frozen=True)
class SearchFilters:
    kind: str | None = None
    lang: str | None = None
    section: str | None = None

    def clauses(self) -> list[dict[str, Any]]:
        # Seuls les contenus publiés sont cherchables, même si un autre statut a été indexé par erreur.
        clauses: list[dict[str, Any]] = [{"term": {"status": "published"}}]
        for field in ("kind", "lang", "section"):
            value = getattr(self, field)
            if value:
                clauses.append({"term": {field: value}})
        return clauses


def is_exact_phrase(query: str) -> bool:
    return len(query) > 2 and query.startswith('"') and query.endswith('"')


def lexical_query(query: str, filters: SearchFilters) -> dict[str, Any]:
    text = query.strip().strip('"').strip()
    if is_exact_phrase(query.strip()):
        return {"bool": {"must": [{"multi_match": {"query": text, "type": "phrase", "fields": _PHRASE_FIELDS}}], "filter": filters.clauses()}}
    return {
        "bool": {
            "must": [
                {
                    "multi_match": {
                        "query": text,
                        "type": "best_fields",
                        "fields": _TEXT_FIELDS,
                        "fuzziness": "AUTO",
                        "prefix_length": 1,
                        "minimum_should_match": "2<75%",
                    }
                }
            ],
            "should": [{"multi_match": {"query": text, "type": "phrase", "fields": _PHRASE_FIELDS, "boost": 3}}],
            "filter": filters.clauses(),
        }
    }


def knn_query(vector: list[float], filters: SearchFilters, k: int, min_similarity: float) -> dict[str, Any]:
    return {
        "field": "embedding",
        "query_vector": vector,
        "k": k,
        "num_candidates": max(50, k * 5),
        "similarity": min_similarity,
        "filter": {"bool": {"filter": filters.clauses()}},
    }


# Marqueurs de versets dans le texte indexé : [n] en français, ﴾n﴿ (chiffres arabes orientaux) en arabe.
# Ils permettent d'aligner les langues : un passage trouvé d'un côté est cité dans la langue de l'interface.
_FR_VERSE_MARK = re.compile(r"\s\[(\d{1,3})\]")
_AR_VERSE_MARK = re.compile(r"﴾([0-9٠-٩]{1,3})﴿")
_EASTERN = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def _truncate(text: str) -> str:
    text = text.strip()
    return text[:SNIPPET_LENGTH] + ("…" if len(text) > SNIPPET_LENGTH else "")


def _verse_numbers(fragments: list[str]) -> set[int]:
    """Numéros de versets cités dans des fragments surlignés (marqueurs français et/ou arabes)."""
    numbers: set[int] = set()
    for fragment in fragments:
        plain = fragment.replace(MARK_START, "").replace(MARK_END, "")
        for match in _FR_VERSE_MARK.finditer(plain):
            numbers.add(int(match.group(1)))
        for match in _AR_VERSE_MARK.finditer(plain):
            numbers.add(int(match.group(1).translate(_EASTERN)))
    return numbers


def _verses_of(text: str, locale: str) -> list[tuple[int, str]]:
    """Découpe un passage en (numéro, contenu) de versets grâce à ses marqueurs."""
    pattern = _AR_VERSE_MARK if locale == "ar" else _FR_VERSE_MARK
    verses: list[tuple[int, str]] = []
    position = 0
    for match in pattern.finditer(text):
        number = int(match.group(1).translate(_EASTERN))
        content = text[position : match.start()].strip()
        if content:
            verses.append((number, content))
        position = match.end()
    return verses


_SENTENCE_END = tuple(".!?”»؟…۔")


def _honest_fragment(fragment: str, full_text: str = "") -> str:
    """Un fragment coupé en plein milieu doit le montrer. La comparaison avec le texte
    source distingue une vraie coupure d'un extrait complet qui finirait sans point."""
    plain = fragment.replace(MARK_START, "").replace(MARK_END, "").strip()
    out = fragment.strip()
    if not plain:
        return out
    source = full_text.strip()
    starts_text = bool(source) and len(plain) >= 12 and source.startswith(plain[:12])
    ends_text = bool(source) and len(plain) >= 12 and source.endswith(plain[-12:])
    if not starts_text and (plain[0].islower() or plain[0] in ",;:" or (source and not source.startswith(plain[:12]))):
        out = "… " + out
    if not ends_text and not plain.endswith(_SENTENCE_END):
        out = out + " …"
    return out


def build_snippet(hit: dict[str, Any], locale: str = "fr") -> str:
    """Extrait dans la langue de l'interface : surlignage si la requête y a matché,
    sinon les mêmes versets que ceux trouvés dans l'autre langue (alignement par marqueurs),
    sinon le début du texte — les hadiths, courts, y sont cités quasiment entiers."""
    # langue d'affichage -> champ privilégié ; le repli évite les trous pour les
    # documents sans texte dans la langue (102 hadiths sans anglais dans la source)
    user_fields = {"ar": ["text_ar", "text_fr"], "en": ["text_en", "text_fr"], "fr": ["text_fr"]}
    chain = user_fields.get(locale, ["text_fr"])
    user_field = next((f for f in chain if hit["_source"].get(f)), chain[-1])
    highlights = hit.get("highlight", {})
    source = hit["_source"]
    user_text: str = source.get(user_field) or ""
    if highlights.get(user_field):
        return " … ".join(_honest_fragment(f, user_text) for f in highlights[user_field])
    fragments = []
    for field in ("text_ar", "text_fr", "text_en", "text", "text.ar", "text.fr"):
        if field != user_field:
            fragments.extend(highlights.get(field) or [])
    numbers = _verse_numbers(fragments)
    if numbers and user_text:
        verses = _verses_of(user_text, locale)
        selected = [content for number, content in verses if number in numbers]
        if selected:
            return _truncate(" ".join(selected))
    if user_text:
        return _truncate(user_text)
    # Contenus anciens (CMS) sans champs par langue : comportement historique.
    for field in ("text", "text.ar", "text.fr"):
        legacy = hit.get("highlight", {}).get(field)
        if legacy:
            return " … ".join(_honest_fragment(f, source.get("text", "")) for f in legacy)
    text: str = source.get("text", "")
    return _truncate(text)


def to_hit(hit: dict[str, Any], score: float, match: str, locale: str = "fr") -> Hit:
    source = hit["_source"]
    localized = {"ar": "title_ar", "en": "title_en"}.get(locale)
    title = source.get(localized) if localized and source.get(localized) else source["title"]
    return Hit(
        id=hit["_id"],
        kind=source["kind"],
        title=title,
        snippet=build_snippet(hit, locale),
        lang=source["lang"],
        url=source.get("url"),
        anchor=source.get("anchor"),
        section=source.get("section"),
        author=source.get("author"),
        work=source.get("work"),
        source_nature=source.get("source_nature"),
        refs=source.get("refs", []),
        score=round(score, 6),
        match=match,  # type: ignore[arg-type]
    )


def document_body(doc: IndexDocument, vector: list[float] | None) -> dict[str, Any]:
    body = doc.model_dump(exclude={"id"}, exclude_none=True, mode="json")
    if vector is not None:
        body["embedding"] = vector
    return body


class SearchEngine:
    def __init__(
        self,
        es: AsyncElasticsearch,
        index: str,
        embedder: Embedder | None,
        min_similarity: float,
        reranker: Reranker | None = None,
        rerank_top_n: int = 12,
        semantic_weight: float = 2.0,
    ) -> None:
        self.es = es
        self.index = index
        self.embedder = embedder
        self.min_similarity = min_similarity
        self.reranker = reranker
        self.rerank_top_n = rerank_top_n
        self.semantic_weight = semantic_weight

    async def ensure_index(self) -> bool:
        if await self.es.indices.exists(index=self.index):
            return False
        dims = self.embedder.dims if self.embedder else None
        await self.es.indices.create(index=self.index, settings=INDEX_SETTINGS, mappings=index_mappings(dims))
        return True

    async def search(self, query: str, filters: SearchFilters, limit: int, locale: str = "fr") -> SearchResponse:
        size = limit * 2
        lexical = await self.es.search(
            index=self.index, query=lexical_query(query, filters), highlight=HIGHLIGHT, size=size, source_excludes=["embedding"]
        )
        lexical_hits: list[dict[str, Any]] = lexical["hits"]["hits"]

        semantic_hits: list[dict[str, Any]] = []
        hybrid = self.embedder is not None and not is_exact_phrase(query.strip())
        if hybrid and self.embedder is not None:
            vector = (await asyncio.to_thread(self.embedder.embed_query, [query]))[0]
            semantic = await self.es.search(
                index=self.index, knn=knn_query(vector, filters, size, self.min_similarity), size=size, source_excludes=["embedding"]
            )
            semantic_hits = semantic["hits"]["hits"]

        lexical_ids = [h["_id"] for h in lexical_hits]
        semantic_ids = [h["_id"] for h in semantic_hits]
        # Les résultats lexicaux priment : ils portent le surlignage des mots trouvés.
        by_id = {h["_id"]: h for h in semantic_hits} | {h["_id"]: h for h in lexical_hits}
        fused = reciprocal_rank_fusion([lexical_ids, semantic_ids], weights=[1.0, self.semantic_weight])

        def match_of(doc_id: str) -> str:
            in_lexical, in_semantic = doc_id in lexical_ids, doc_id in semantic_ids
            return "both" if in_lexical and in_semantic else "lexical" if in_lexical else "semantic"

        # Diversité de corpus : un corpus abondant (hadiths) ne doit pas rendre invisible
        # un corpus rare (Coran). Le meilleur document de chaque kind est garanti en tête,
        # le reste suit l'ordre de fusion.
        pool = fused[: limit * 4]
        best_by_kind: dict[str, tuple[str, float]] = {}
        for doc_id, score in pool:
            kind = str(by_id[doc_id]["_source"].get("kind", ""))
            if kind not in best_by_kind:
                best_by_kind[kind] = (doc_id, score)
        guaranteed = sorted(best_by_kind.values(), key=lambda item: item[1], reverse=True)
        selected: list[tuple[str, float]] = []
        for item in guaranteed[:limit]:
            selected.append(item)
        for item in fused:
            if len(selected) >= limit:
                break
            if item not in selected:
                selected.append(item)
        selected = selected[:limit]

        # Corpus invisible : la domination peut être totale (ex. « jeûne » noyé sous les
        # hadiths, aucun passage coranique dans les candidats). Une recherche ciblée
        # garantit alors la représentation du corpus manquant — sauf filtre explicite.
        if not filters.kind and selected:
            present = {str(by_id[doc_id]["_source"].get("kind", "")) for doc_id, _ in selected}
            for missing in [k for k in ("quran", "hadith") if k not in present]:
                fallback = await self.es.search(
                    index=self.index,
                    query=lexical_query(query, SearchFilters(kind=missing)),
                    highlight=HIGHLIGHT,
                    size=1,
                    source_excludes=["embedding"],
                )
                if fallback["hits"]["hits"]:
                    best = fallback["hits"]["hits"][0]
                    if best["_id"] not in by_id:
                        by_id[best["_id"]] = best
                        lexical_ids.append(best["_id"])
                    insert_at = min(len(present), len(selected))
                    selected.insert(insert_at, (best["_id"], selected[insert_at - 1][1] if insert_at else (selected[0][1] if selected else 0.0)))
                    selected = selected[:limit]
                    present.add(missing)

        if self.reranker and selected:
            # Le cross-encodeur retrie les N premiers candidats : il lit le couple
            # (requête, passage) en entier, contrairement à la similarité de vecteurs.
            head = selected[: self.rerank_top_n]
            pairs = [(query, f"{by_id[doc_id]['_source']['title']}\n{by_id[doc_id]['_source'].get('text', '')[:800]}") for doc_id, _ in head]
            scores = await asyncio.to_thread(self.reranker.score_pairs, pairs)
            order = sorted(range(len(head)), key=lambda i: scores[i], reverse=True)
            selected = [head[i] for i in order] + selected[self.rerank_top_n :]

        hits = [to_hit(by_id[doc_id], score, match_of(doc_id), locale) for doc_id, score in selected]
        return SearchResponse(query=query, mode="hybrid" if hybrid else "lexical", total=len(fused), hits=hits)

    async def suggest(self, prefix: str, limit: int) -> list[str]:
        result = await self.es.search(
            index=self.index,
            query={
                "bool": {
                    "must": [
                        {
                            "multi_match": {
                                "query": prefix,
                                "type": "bool_prefix",
                                "fields": ["title.suggest", "title.suggest._2gram", "title.suggest._3gram"],
                            }
                        }
                    ],
                    "filter": SearchFilters().clauses(),
                }
            },
            source_includes=["title"],
            size=limit * 2,
        )
        titles = dict.fromkeys(h["_source"]["title"] for h in result["hits"]["hits"])
        return list(titles)[:limit]

    async def upsert(self, docs: list[IndexDocument]) -> IndexReport:
        published = [d for d in docs if d.status == "published"]
        withdrawn = [d for d in docs if d.status != "published"]
        vectors: list[list[float] | None] = [None] * len(published)
        if self.embedder and published:
            # Le modèle tronque lui-même à sa limite de tokens ; on lui donne assez pour les passages longs.
            texts = [f"{d.title}\n{d.text[:4000]}" for d in published]
            vectors = list(await asyncio.to_thread(self.embedder.embed_documents, texts))

        operations: list[dict[str, Any]] = []
        for doc, vector in zip(published, vectors, strict=True):
            operations += [{"index": {"_index": self.index, "_id": doc.id}}, document_body(doc, vector)]
        for doc in withdrawn:
            operations.append({"delete": {"_index": self.index, "_id": doc.id}})
        if not operations:
            return IndexReport(indexed=0, deleted=0, errors=0)

        result = await self.es.bulk(operations=operations, refresh="wait_for")
        errors = sum(
            1
            for item in result["items"]
            for action, outcome in item.items()
            if outcome.get("error") and not (action == "delete" and outcome.get("status") == 404)
        )
        return IndexReport(indexed=len(published), deleted=len(withdrawn), errors=errors)

    async def delete(self, doc_id: str) -> None:
        await self.es.options(ignore_status=404).delete(index=self.index, id=doc_id, refresh="wait_for")
