"""Fusion des classements lexical et sémantique (Reciprocal Rank Fusion).

Calculée ici plutôt que par le `retriever: rrf` d'Elasticsearch, soumis à licence selon les versions.
"""

from collections.abc import Sequence


def reciprocal_rank_fusion(rankings: Sequence[Sequence[str]], k: int = 60, weights: Sequence[float] | None = None) -> list[tuple[str, float]]:
    """weights : poids par classement (ex. [1.0, 2.0] pour favoriser le semantique)."""
    weights = weights or [1.0] * len(rankings)
    scores: dict[str, float] = {}
    for weight, ranking in zip(weights, rankings, strict=True):
        for rank, doc_id in enumerate(ranking, start=1):
            scores[doc_id] = scores.get(doc_id, 0.0) + weight / (k + rank)
    return sorted(scores.items(), key=lambda item: item[1], reverse=True)
