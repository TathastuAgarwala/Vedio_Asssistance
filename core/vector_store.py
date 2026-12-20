import hashlib
import math
import os
import re
import requests
from langchain_chroma import Chroma
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_text_splitters import RecursiveCharacterTextSplitter

CHROMA_DIR = "vector_db"
COLLECTION_NAME = "meeting_transcript"
EMBEDDING_MODEL = "all-MiniLM-L6-v2"

_embeddings = None


class _LocalHashEmbeddings(Embeddings):
    """Zero-dependency, 0-MB RAM fallback embeddings using hashed word/char n-grams."""

    def __init__(self, dim: int = 384):
        self.dim = dim

    def _embed_one(self, text: str) -> list[float]:
        vec = [0.0] * self.dim
        tokens = re.findall(r"\w+", (text or "").lower())
        if not tokens:
            vec[0] = 1.0
            return vec
        for tok in tokens:
            h = int(hashlib.blake2b(tok.encode("utf-8"), digest_size=8).hexdigest(), 16)
            idx = h % self.dim
            sign = 1.0 if ((h >> 8) & 1) else -1.0
            vec[idx] += sign
        norm = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [v / norm for v in vec]

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        return [self._embed_one(t) for t in texts]

    def embed_query(self, text: str) -> list[float]:
        return self._embed_one(text)


class _MistralHTTPEmbeddings(Embeddings):
    """Lightweight Mistral embeddings client via REST API with automatic fallback on 401/402."""

    def __init__(self, api_key: str, model: str = "mistral-embed"):
        self.api_key = api_key
        self.model = model
        self._fallback: Embeddings | None = None

    def _get_fallback(self) -> Embeddings:
        if self._fallback is None:
            try:
                from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

                ef = DefaultEmbeddingFunction()

                class _ChromaONNXEmbeddings(Embeddings):
                    def embed_documents(self, texts: list[str]) -> list[list[float]]:
                        return [list(map(float, v)) for v in ef(texts)]

                    def embed_query(self, text: str) -> list[float]:
                        return list(map(float, ef([text])[0]))

                # Smoke-test once so tokenizer/ONNX errors fall back cleanly
                _ = _ChromaONNXEmbeddings().embed_query("test")
                self._fallback = _ChromaONNXEmbeddings()
            except Exception:
                self._fallback = _LocalHashEmbeddings()
        return self._fallback

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        if self._fallback is not None:
            return self._fallback.embed_documents(texts)

        embeddings: list[list[float]] = []
        batch_size = 32
        for i in range(0, len(texts), batch_size):
            batch = [t if t else " " for t in texts[i : i + batch_size]]
            resp = requests.post(
                "https://api.mistral.ai/v1/embeddings",
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Content-Type": "application/json",
                },
                json={"model": self.model, "input": batch},
                timeout=60,
            )
            if resp.status_code in (401, 402, 429):
                return self._get_fallback().embed_documents(texts)
            resp.raise_for_status()
            data = sorted(resp.json()["data"], key=lambda item: item["index"])
            embeddings.extend(item["embedding"] for item in data)
        return embeddings

    def embed_query(self, text: str) -> list[float]:
        return self.embed_documents([text])[0]


def get_embeddings():
    global _embeddings
    if _embeddings is None:
        mistral_key = os.getenv("MISTRAL_API_KEY")
        if mistral_key:
            _embeddings = _MistralHTTPEmbeddings(
                api_key=mistral_key,
                model=os.getenv("MISTRAL_EMBED_MODEL", "mistral-embed"),
            )
        else:
            from langchain_huggingface import HuggingFaceEmbeddings

            _embeddings = HuggingFaceEmbeddings(
                model_name=EMBEDDING_MODEL,
                model_kwargs={"device": "cpu"},
            )
    return _embeddings


def build_vector_store(transcript: str, collection_name: str = COLLECTION_NAME) -> Chroma:
    print(f"Building vector store ({collection_name})")

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=500,
        chunk_overlap=50,
    )
    chunks = splitter.split_text(transcript)

    if not chunks:
        chunks = [transcript or "Empty transcript."]

    docs = [
        Document(page_content=chunk, metadata={"chunk_index": i})
        for i, chunk in enumerate(chunks)
    ]

    embeddings = get_embeddings()
    # Reset collection if it already exists so each session has a clean index
    try:
        existing = Chroma(
            collection_name=collection_name,
            embedding_function=embeddings,
            persist_directory=CHROMA_DIR,
        )
        existing.delete_collection()
    except Exception:
        pass

    vector_store = Chroma.from_documents(
        documents=docs,
        embedding=embeddings,
        collection_name=collection_name,
        persist_directory=CHROMA_DIR,
    )

    return vector_store


def load_vector_store(collection_name: str = COLLECTION_NAME) -> Chroma:
    embeddings = get_embeddings()
    vector_store = Chroma(
        collection_name=collection_name,
        embedding_function=embeddings,
        persist_directory=CHROMA_DIR,
    )

    return vector_store


def get_retriever(vector_store: Chroma, k: int = 4):
    return vector_store.as_retriever(
        search_type="similarity",
        search_kwargs={"k": k},
    )


