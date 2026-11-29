from model_handler import generate

TONE_GUIDANCE = {
    "natural": "Use clear, natural, fluent language. Vary sentence structure without forcing slang.",
    "simpler": "Use plain language, shorter sentences, and explain jargon only when needed.",
    "academic": "Use a precise, formal academic style. Preserve qualifications and technical terminology.",
    "casual": "Use a relaxed, conversational style while remaining respectful and clear.",
    "professional": "Use polished, confident workplace language without sounding stiff.",
}

PASS_PROMPTS = [
    ("Deep Rewrite", "Rewrite the passage for clarity and natural flow. Reorganize sentences where useful, but preserve every key idea, factual detail, and intended meaning."),
    ("Flow & Variation", "Edit the passage for rhythm, transitions, and sentence variety. Remove repetition and awkward phrasing. Do not add facts."),
    ("Final Polish", "Proofread and lightly polish the passage. Keep it authentic and readable; do not insert deliberate errors or change the meaning."),
]

def humanize(text, provider="openai", model=None, tone="natural", temperature=0.72, passes=3):
    tone_note = TONE_GUIDANCE.get(tone, TONE_GUIDANCE["natural"])
    current = text.strip()
    outputs = []
    for name, instruction in PASS_PROMPTS[:passes]:
        prompt = f"""Editing goal: {instruction}
Style: {tone_note}
Important: retain the author's meaning, factual claims, quotations, references, and any technical terms. Do not fabricate personal experiences or sources. Return only the edited text.

TEXT:
{current}"""
        current = generate(prompt, provider, model, temperature)
        if not current:
            raise RuntimeError(f"The model returned an empty result during {name}.")
        outputs.append({"name": name, "output": current})
    return {"original": text, "final": current, "passes": outputs}
