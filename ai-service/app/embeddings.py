import math
import os
import re
from collections import Counter
from typing import Iterable, List, Sequence

import numpy as np


TOKEN_RE = re.compile(r"[a-z0-9][a-z0-9+#./-]*")


def tokenize(text: str) -> List[str]:
    return TOKEN_RE.findall(text.lower())


def char_ngrams(tokens: Sequence[str], n: int = 3) -> List[str]:
    grams: List[str] = []
    for tok in tokens:
        if len(tok) < n:
            grams.append(tok)
        else:
            for i in range(len(tok) - n + 1):
                grams.append(tok[i : i + n])
    return grams


def cosine_similarity(vec_a: np.ndarray, vec_b: np.ndarray) -> float:
    """Compute cosine similarity sim(A, B) = (A · B) / (||A|| ||B||)."""
    norm_a = float(np.linalg.norm(vec_a))
    norm_b = float(np.linalg.norm(vec_b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    sim = float(np.dot(vec_a, vec_b) / (norm_a * norm_b))
    return max(0.0, min(1.0, sim))


class EmbeddingEngine:
    """
    Hybrid embedding provider:
    - Uses SentenceTransformers when installed and EMBEDDING_BACKEND != 'tfidf'.
    - Uses deterministic TF-IDF + char-trigram hashed vectors otherwise (fast, offline-safe).
    """

    def __init__(self, dim: int = 384) -> None:
        self.dim = dim
        self.backend_pref = os.getenv("EMBEDDING_BACKEND", "auto").lower()
        self.model_name = os.getenv(
            "EMBEDDING_MODEL_NAME", "sentence-transformers/all-MiniLM-L6-v2"
        )
        self._st_model = None
        self.model_version = "skillbridge-tfidf-trigram-v1"

        if self.backend_pref in ("auto", "sentence-transformers"):
            try:
                from sentence_transformers import SentenceTransformer  # type: ignore

                self._st_model = SentenceTransformer(self.model_name)
                self.model_version = f"st:{self.model_name}"
            except Exception:
                self._st_model = None

    def embed_texts(self, texts: Iterable[str]) -> List[np.ndarray]:
        text_list = list(texts)
        if not text_list:
            return []

        if self._st_model is not None:
            vectors = self._st_model.encode(text_list, normalize_embeddings=True)
            return [np.asarray(v, dtype=np.float32) for v in vectors]

        # Deterministic hashed TF-IDF + character trigram projection
        tokenized = [tokenize(t) for t in text_list]
        doc_count = len(tokenized)
        df: Counter[str] = Counter()
        for toks in tokenized:
            feats = set(toks + char_ngrams(toks, 3))
            for f in feats:
                df[f] += 1

        vectors: List[np.ndarray] = []
        for toks in tokenized:
            vec = np.zeros(self.dim, dtype=np.float32)
            feats = toks + char_ngrams(toks, 3)
            tf = Counter(feats)
            for feat, count in tf.items():
                idf = math.log((1 + doc_count) / (1 + df[feat])) + 1.0
                weight = (1.0 + math.log(count)) * idf
                # Deterministic polynomial rolling hash bucket
                idx = sum((i + 1) * ord(ch) for i, ch in enumerate(feat)) % self.dim
                vec[idx] += weight
            norm = float(np.linalg.norm(vec))
            if norm > 0.0:
                vec /= norm
            vectors.append(vec)
        return vectors

    def similarity(self, text_a: str, text_b: str) -> float:
        vecs = self.embed_texts([text_a, text_b])
        if len(vecs) != 2:
            return 0.0
        return cosine_similarity(vecs[0], vecs[1])
