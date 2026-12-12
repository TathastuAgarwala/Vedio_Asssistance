"""Shared LLM factory using Mistral AI (primary) with automatic Sarvam AI fallback."""

import os
import requests
from dotenv import load_dotenv
from langchain_core.messages import AIMessage
from langchain_core.runnables import RunnableLambda
from langchain_mistralai import ChatMistralAI


def _sarvam_chat_callable(sarvam_key: str, temperature: float):
    model = os.getenv("SARVAM_CHAT_MODEL", "sarvam-105b")
    if model == "sarvam-m":
        model = "sarvam-105b"

    def _invoke(prompt_value):
        messages = []
        for msg in prompt_value.to_messages():
            role = "user"
            if msg.type == "system":
                role = "system"
            elif msg.type == "ai":
                role = "assistant"
            messages.append({"role": role, "content": msg.content})

        resp = requests.post(
            "https://api.sarvam.ai/v1/chat/completions",
            headers={
                "api-subscription-key": sarvam_key,
                "Content-Type": "application/json",
            },
            json={
                "model": model,
                "messages": messages,
                "temperature": temperature,
                "max_tokens": 4096,
                "reasoning_effort": "low",
            },
            timeout=90,
        )
        if not resp.ok:
            raise RuntimeError(f"Sarvam AI error {resp.status_code}: {resp.text}")
        data = resp.json()
        content = (data["choices"][0]["message"]["content"] or "").strip()
        return AIMessage(content=content)

    return RunnableLambda(_invoke)


def get_llm(temperature: float = 0.3):
    """Return a configured chat LLM runnable.

    Tries Mistral (`mistral-small-latest`) when `MISTRAL_API_KEY` is set,
    and falls back to Sarvam (`sarvam-105b`) if Mistral is unset or fails
    with a billing/auth error (401/402).
    """
    load_dotenv(override=True)
    mistral_key = os.getenv("MISTRAL_API_KEY")
    sarvam_key = os.getenv("SARVAM_API_KEY")

    if mistral_key and sarvam_key:
        mistral_llm = ChatMistralAI(
            model=os.getenv("MISTRAL_MODEL", "mistral-small-latest"),
            mistral_api_key=mistral_key,
            temperature=temperature,
        )
        sarvam_llm = _sarvam_chat_callable(sarvam_key, temperature)

        def _with_fallback(prompt_value):
            try:
                return mistral_llm.invoke(prompt_value)
            except Exception as exc:
                msg = str(exc)
                if "402" in msg or "401" in msg or "billing" in msg.lower():
                    return sarvam_llm.invoke(prompt_value)
                raise

        return RunnableLambda(_with_fallback)

    if mistral_key:
        return ChatMistralAI(
            model=os.getenv("MISTRAL_MODEL", "mistral-small-latest"),
            mistral_api_key=mistral_key,
            temperature=temperature,
        )

    if sarvam_key:
        return _sarvam_chat_callable(sarvam_key, temperature)

    raise RuntimeError(
        "MISTRAL_API_KEY or SARVAM_API_KEY is not set. Click 'API keys' in the top-right "
        "or add them to .env."
    )
