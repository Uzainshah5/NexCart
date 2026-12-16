import os
from functools import lru_cache

DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free"


def _get_openrouter_api_key() -> str | None:
    """Resolve OpenRouter API key supporting both OPENROUTER_API_KEY and OPEN_ROUTER_API_KEY."""
    return (
        os.getenv("OPENROUTER_API_KEY") or os.getenv("OPEN_ROUTER_API_KEY") or ""
    ).strip() or None


def _resolve_llm_provider() -> str:
    """Determine active LLM provider from env, preferring OpenRouter when configured."""
    explicit = (os.getenv("LLM_PROVIDER") or "").strip().lower()
    if explicit:
        return explicit
    if _get_openrouter_api_key() and not (os.getenv("GEMINI_API_KEY") or "").strip():
        return "openrouter"
    return "gemini"


@lru_cache(maxsize=1)
def get_llm():
    llm_provider = _resolve_llm_provider()

    if llm_provider == "ollama":
        from langchain_community.llms import Ollama

        model = os.getenv("OLLAMA_MODEL", "mistral")
        base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
        print(f"[LLM] Ollama: {model}")
        return Ollama(model=model, base_url=base_url)

    if llm_provider == "openrouter":
        from langchain_openai import ChatOpenAI

        api_key = _get_openrouter_api_key()
        if not api_key:
            raise ValueError(
                "OPENROUTER_API_KEY (or OPEN_ROUTER_API_KEY) is required when LLM_PROVIDER=openrouter"
            )

        model = (
            os.getenv("OPENROUTER_MODEL") or DEFAULT_OPENROUTER_MODEL
        ).strip() or DEFAULT_OPENROUTER_MODEL
        print(f"[LLM] OpenRouter: {model}")
        return ChatOpenAI(
            base_url="https://openrouter.ai/api/v1",
            api_key=api_key,
            model=model,
            temperature=0.2,
            extra_body={"reasoning": {"enabled": False}},
        )

    if llm_provider == "gemini":
        from langchain_google_genai import ChatGoogleGenerativeAI

        api_key = os.getenv("GEMINI_API_KEY")
        if not api_key:
            raise ValueError("GEMINI_API_KEY is required when LLM_PROVIDER=gemini")

        model = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")
        print(f"[LLM] Gemini: {model}")
        return ChatGoogleGenerativeAI(
            model=model,
            google_api_key=api_key,
            temperature=0.2,
        )

    raise ValueError(f"Unknown LLM_PROVIDER: {llm_provider}")
