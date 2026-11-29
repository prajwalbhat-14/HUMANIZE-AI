import os
import requests
from openai import OpenAI

def generate(prompt, provider="openai", model=None, temperature=0.72):
    if provider == "ollama":
        model = model or "llama3.2"
        response = requests.post(
            "http://localhost:11434/api/generate",
            json={"model": model, "prompt": prompt, "stream": False,
                  "options": {"temperature": float(temperature)}},
            timeout=180,
        )
        response.raise_for_status()
        return response.json().get("response", "").strip()

    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("OPENAI_API_KEY is missing. Add it to backend/.env, or select Ollama.")
    client = OpenAI(api_key=api_key)
    response = client.chat.completions.create(
        model=model or "gpt-4o-mini",
        temperature=float(temperature),
        messages=[
            {"role": "system", "content": "You are a careful writing editor. Preserve the author's meaning, facts, names, citations, and level of certainty. Never invent evidence or add unsupported claims."},
            {"role": "user", "content": prompt},
        ],
    )
    return (response.choices[0].message.content or "").strip()
