from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="SEARCH_", env_file=".env", extra="ignore")

    es_url: str = "http://localhost:9200"
    index_prefix: str = "jamah"
    index_token: str = ""
    # Vide = recherche mot à mot seule. Ex. : sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
    embedding_model: str = ""
    embedding_cache_dir: str | None = None
    # Cosinus brut e5 (ES le compare avant transformation en score). Mesures 22/12 sur la
    # production : bruit sémantique <= 0.818 (requêtes translittérées hors vocabulaire),
    # pertinence réelle >= 0.834 (passages canoniques) — 0.826 coupe le bruit au milieu de
    # l'intervalle. L'ancien 0.20 ne filtrait rien : tout passage e5 dépasse 0.80.
    semantic_min_similarity: float = 0.826
    # Re-ranking cross-encodeur des premiers candidats (vide = désactivé). Ex. : jinaai/jina-reranker-v2-base-multilingual
    rerank_model: str = ""
    rerank_top_n: int = 12
    # Poids du rang semantique dans la fusion RRF (lexical = 1.0)
    semantic_weight: float = 2.0

    @property
    def content_index(self) -> str:
        return f"{self.index_prefix}-content"


@lru_cache
def get_settings() -> Settings:
    return Settings()
