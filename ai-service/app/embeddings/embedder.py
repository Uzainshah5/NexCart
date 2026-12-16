import os
from functools import lru_cache

DEFAULT_OPENROUTER_EMBEDDING_MODEL = "nvidia/nemotron-3.5-embed-8b:free"
DEFAULT_HF_EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"


def _get_openrouter_api_key() -> str | None:
    """Resolve OpenRouter API key supporting both OPENROUTER_API_KEY and OPEN_ROUTER_API_KEY."""
    return (
        os.getenv("OPENROUTER_API_KEY") or os.getenv("OPEN_ROUTER_API_KEY") or ""
    ).strip() or None


def _resolve_embedding_provider() -> str:
    explicit = (os.getenv("EMBEDDING_PROVIDER") or "").strip().lower()
    if explicit:
        return explicit
    if _get_openrouter_api_key():
        return "openrouter"
    return "huggingface"


def _detect_device() -> str:
    """Detect the best available compute device: CUDA > MPS > CPU."""
    import torch

    if torch.cuda.is_available():
        return "cuda"
    if hasattr(torch.backends, "mps") and torch.backends.mps.is_available():
        return "mps"
    return "cpu"


@lru_cache(maxsize=1)
def get_embedder():
    provider = _resolve_embedding_provider()

    if provider == "openrouter":
        from langchain_openai import OpenAIEmbeddings

        api_key = _get_openrouter_api_key()
        if not api_key:
            raise ValueError(
                "OPENROUTER_API_KEY (or OPEN_ROUTER_API_KEY) is required when EMBEDDING_PROVIDER=openrouter"
            )

        model = (
            os.getenv("EMBEDDING_MODEL") or DEFAULT_OPENROUTER_EMBEDDING_MODEL
        ).strip() or DEFAULT_OPENROUTER_EMBEDDING_MODEL
        print(f"[Embedder] Using OpenRouter cloud embeddings: {model}")
        return OpenAIEmbeddings(
            model=model,
            api_key=api_key,
            base_url="https://openrouter.ai/api/v1",
            check_embedding_ctx_length=False,
        )

    if provider == "huggingface":
        from langchain_huggingface import HuggingFaceEmbeddings

        model = (
            os.getenv("EMBEDDING_MODEL") or DEFAULT_HF_EMBEDDING_MODEL
        ).strip() or DEFAULT_HF_EMBEDDING_MODEL
        device = _detect_device()
        print(f"[Embedder] Loading local model: {model} on device: {device}")
        return HuggingFaceEmbeddings(
            model_name=model,
            model_kwargs={"device": device},
            encode_kwargs={"normalize_embeddings": True},
        )

    raise ValueError(f"Unknown EMBEDDING_PROVIDER: {provider}")
