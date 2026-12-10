"""Vecteurs sémantiques multilingues (arabe, français), calculés localement : aucune API externe."""

from typing import Protocol


class Embedder(Protocol):
    dims: int

    def embed_query(self, texts: list[str]) -> list[list[float]]: ...

    def embed_documents(self, texts: list[str]) -> list[list[float]]: ...


class FastEmbedder:
    """Modèle ONNX via fastembed (CPU). Exemples : sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2,
    intfloat/multilingual-e5-large. Les modèles e5 exigent les préfixes « query: » / « passage: »."""

    def __init__(self, model_name: str, cache_dir: str | None = None) -> None:
        from fastembed import TextEmbedding  # dépendance optionnelle (requirements-semantic.txt)

        self._model = TextEmbedding(model_name=model_name, cache_dir=cache_dir)
        is_e5 = "e5" in model_name.lower()
        self._query_prefix = "query: " if is_e5 else ""
        self._document_prefix = "passage: " if is_e5 else ""
        self.dims = len(self.embed_query(["dimension"])[0])

    def embed_query(self, texts: list[str]) -> list[list[float]]:
        return [vector.tolist() for vector in self._model.embed([self._query_prefix + t for t in texts])]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [vector.tolist() for vector in self._model.embed([self._document_prefix + t for t in texts])]


def load_embedder(model_name: str, cache_dir: str | None = None) -> Embedder | None:
    return FastEmbedder(model_name, cache_dir) if model_name else None
