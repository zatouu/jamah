"""Re-ranking cross-encodeur : retrie les premiers candidats fusionnés, en local (CPU).

Le cross-encodeur voit le couple (requête, passage) en entier — bien plus précis que la
similarité de vecteurs — mais coûteux : on ne l'applique qu'aux N premiers candidats.
Modèle vide = désactivé.
"""

from typing import Protocol


class Reranker(Protocol):
    def score_pairs(self, pairs: list[tuple[str, str]]) -> list[float]: ...


class FastReranker:
    """Cross-encodeur ONNX via fastembed (ex. jinaai/jina-reranker-v2-base-multilingual)."""

    def __init__(self, model_name: str, cache_dir: str | None = None) -> None:
        from fastembed.rerank.cross_encoder import TextCrossEncoder  # dépendance optionnelle

        self._model = TextCrossEncoder(model_name=model_name, cache_dir=cache_dir)

    def score_pairs(self, pairs: list[tuple[str, str]]) -> list[float]:
        if not pairs:
            return []
        queries = [query for query, _ in pairs]
        documents = [document for _, document in pairs]
        return [float(score) for score in self._model.rerank_pairs(list(zip(queries, documents, strict=True)))]


def load_reranker(model_name: str, cache_dir: str | None = None) -> Reranker | None:
    return FastReranker(model_name, cache_dir) if model_name else None
