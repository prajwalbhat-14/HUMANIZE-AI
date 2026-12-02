"""Deterministic, local-only originality indicators and writing diagnostics."""

import math
import re
from collections import Counter


_WORD_PATTERN = re.compile(r"[^\W_]+(?:['’][^\W_]+)*", re.UNICODE)
_SENTENCE_PATTERN = re.compile(r"(?<=[.!?])\s+")
_QUOTE_PATTERN = re.compile(
    r'"([^"\r\n]{12,})"|“([^”\r\n]{12,})”|‘([^’\r\n]{12,})’'
)
_CITATION_PATTERN = re.compile(
    r"\[\s*\d+(?:\s*[,;-]\s*\d+)*\s*\]"
    r"|\([A-Z][A-Za-z'’-]+(?:\s+et\s+al\.)?,?\s+\d{4}[a-z]?\)"
    r"|\bdoi\s*:"
    r"|\bhttps?://",
    re.IGNORECASE,
)
_CLAIM_PATTERN = re.compile(
    r"\b\d+(?:[,.]\d+)?\s?(?:%|percent|million|billion|thousand)\b"
    r"|\b(?:according to|research shows|studies show|data show)\b",
    re.IGNORECASE,
)
_TRANSITIONS = (
    "however", "therefore", "moreover", "furthermore", "additionally",
    "consequently", "nevertheless", "thus", "in addition", "as a result",
)
_FILLER_PHRASES = (
    "in order to", "it is important to note that", "it should be noted that",
    "basically", "actually", "really", "very", "kind of", "sort of",
)
_PARAGRAPH_TRANSITIONS = (
    "however", "therefore", "moreover", "furthermore", "additionally",
    "consequently", "nevertheless", "in addition", "as a result", "next",
    "finally", "first", "second",
)


def _words(text):
    return [match.group(0).casefold() for match in _WORD_PATTERN.finditer(text)]


def _sentences(text):
    return [
        sentence.strip()
        for sentence in _SENTENCE_PATTERN.split(text.strip())
        if sentence.strip()
    ]


def _repeated_phrases(text, min_words=3, max_words=6, limit=8):
    sentence_words = [_words(sentence) for sentence in _sentences(text)]
    candidates = []
    for size in range(max_words, min_words - 1, -1):
        counts = Counter()
        for words in sentence_words:
            counts.update(
                tuple(words[index:index + size])
                for index in range(max(0, len(words) - size + 1))
            )
        for phrase, count in counts.items():
            if count > 1:
                candidates.append((" ".join(phrase), count, size))

    candidates.sort(key=lambda item: (-item[2], -item[1], item[0]))
    selected = []
    for phrase, count, _size in candidates:
        if any(phrase in existing["phrase"] for existing in selected):
            continue
        selected.append(
            {
                "phrase": phrase,
                "count": count,
                "reason": (
                    "This exact phrase occurs multiple times in the supplied "
                    "text."
                ),
                "suggestion": (
                    "Check whether the repetition is intentional; vary or "
                    "remove wording only if the meaning remains unchanged."
                ),
            }
        )
        if len(selected) >= limit:
            break
    return selected


def _citation_marker_near(text, start, end, window=100):
    region_start = max(0, start - window)
    region_end = min(len(text), end + window)
    return bool(_CITATION_PATTERN.search(text[region_start:region_end]))


def _citation_advice(text):
    findings = []
    for match in _QUOTE_PATTERN.finditer(text):
        quoted_text = next((group for group in match.groups() if group), "")
        if len(_words(quoted_text)) < 4:
            continue
        if _citation_marker_near(text, match.start(), match.end()):
            continue
        excerpt = quoted_text.strip()
        if len(excerpt) > 160:
            excerpt = excerpt[:157].rstrip() + "..."
        findings.append(
            {
                "category": "quoted_material",
                "excerpt": excerpt,
                "reason": (
                    "A longer quoted passage was found without a nearby "
                    "recognizable citation marker."
                ),
                "suggestion": (
                    "Check the source and add the appropriate attribution if "
                    "required; this tool does not verify sources."
                ),
            }
        )

    for match in _CLAIM_PATTERN.finditer(text):
        sentence_start = max(
            text.rfind(".", 0, match.start()),
            text.rfind("?", 0, match.start()),
            text.rfind("!", 0, match.start()),
        ) + 1
        sentence_end_candidates = [
            position
            for position in (
                text.find(".", match.end()),
                text.find("?", match.end()),
                text.find("!", match.end()),
            )
            if position >= 0
        ]
        sentence_end = min(sentence_end_candidates) + 1 if sentence_end_candidates else len(text)
        if _citation_marker_near(text, sentence_start, sentence_end, window=0):
            continue
        excerpt = " ".join(text[sentence_start:sentence_end].split())
        if len(excerpt) > 180:
            excerpt = excerpt[:177].rstrip() + "..."
        finding = {
            "category": "claim_may_need_source",
            "excerpt": excerpt,
            "reason": (
                "This sentence contains a numeric or source-attributing "
                "claim that may need supporting evidence."
            ),
            "suggestion": (
                "Review whether a reliable source is needed and cite only a "
                "source that actually supports the claim."
            ),
        }
        if finding not in findings:
            findings.append(finding)
    return findings[:20]


def _jaccard_word_overlap(original_text, revised_text):
    original_words = set(_words(original_text))
    revised_words = set(_words(revised_text))
    union = original_words | revised_words
    if not union:
        return 0.0
    return round(100.0 * len(original_words & revised_words) / len(union), 1)


def _matched_passages(original_text, revised_text, limit=8):
    original_words = _words(original_text)
    revised_words = _words(revised_text)
    phrase_size = 5 if min(len(original_words), len(revised_words)) >= 5 else 3
    original_phrases = Counter(
        " ".join(original_words[index:index + phrase_size])
        for index in range(max(0, len(original_words) - phrase_size + 1))
    )
    revised_phrases = Counter(
        " ".join(revised_words[index:index + phrase_size])
        for index in range(max(0, len(revised_words) - phrase_size + 1))
    )
    common = original_phrases.keys() & revised_phrases.keys()
    return [
        {
            "phrase": phrase,
            "original_count": original_phrases[phrase],
            "revised_count": revised_phrases[phrase],
            "reason": (
                "This exact word sequence appears in both supplied versions; "
                "matching alone does not establish a citation problem."
            ),
        }
        for phrase in sorted(common, key=lambda value: (-len(value.split()), value))[:limit]
    ]


def analyze_originality(original_text="", revised_text=""):
    """Return local textual indicators without claiming plagiarism detection."""
    analysis_text = revised_text or original_text
    has_comparison = bool(original_text and revised_text)
    comparison = {
        "available": has_comparison,
        "method": "case-insensitive unique-word Jaccard overlap",
        "word_overlap_percent": (
            _jaccard_word_overlap(original_text, revised_text)
            if has_comparison else None
        ),
        "matched_passages": (
            _matched_passages(original_text, revised_text)
            if has_comparison else []
        ),
        "explanation": (
            "This is a limited local text-overlap indicator between the two "
            "provided versions. It is not a plagiarism score, does not search "
            "external sources, and cannot determine originality."
        ),
    }
    return {
        "analysis_type": "local_heuristic",
        "disclaimer": (
            "Local indicators are limited writing-review signals, not "
            "plagiarism verification, AI detection, or an external similarity "
            "service."
        ),
        "comparison": comparison,
        "repeated_phrases": _repeated_phrases(analysis_text),
        "citation_guidance": {
            "status": "not_requested",
            "advisory_only": True,
            "findings": [],
            "message": (
                "Citation-needs guidance is opt-in and advisory; sources and "
                "references are not verified or generated."
            ),
        },
    }


def _syllable_count(word):
    normalized = re.sub(r"[^a-z]", "", word.casefold())
    if not normalized:
        return 0
    groups = re.findall(r"[aeiouy]+", normalized)
    count = len(groups)
    if normalized.endswith("e") and count > 1 and not normalized.endswith(("le", "ye")):
        count -= 1
    return max(1, count)


def _flesch_score(sentences, word_list):
    if not sentences or not word_list:
        return None
    sentence_count = len(sentences)
    word_count = len(word_list)
    syllables = sum(_syllable_count(word) for word in word_list)
    return round(
        206.835 - 1.015 * (word_count / sentence_count)
        - 84.6 * (syllables / word_count),
        1,
    )


def analyze_diagnostics(text, language="English"):
    """Produce explainable, deterministic writing-quality signals."""
    sentences = _sentences(text)
    words = _words(text)
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
    sentence_lengths = [len(_words(sentence)) for sentence in sentences]
    findings = []
    repeated_phrases = _repeated_phrases(text, min_words=4, max_words=5, limit=5)

    for phrase in repeated_phrases:
        findings.append(
            {
                "category": "repetition",
                "title": "Repeated phrase",
                "reason": phrase["reason"],
                "suggestion": phrase["suggestion"],
                "evidence": phrase["phrase"],
            }
        )

    opening_counts = Counter()
    for sentence in sentences:
        opening = _words(sentence)[:2]
        if len(opening) == 2 and opening[0] not in {"the", "a", "an", "it", "this"}:
            opening_counts[" ".join(opening)] += 1
    for opening, count in sorted(opening_counts.items()):
        if count > 1:
            findings.append(
                {
                    "category": "sentence_openings",
                    "title": "Repeated sentence opening",
                    "reason": (
                        "Multiple sentences begin with the same two-word "
                        "opening."
                    ),
                    "suggestion": (
                        "Consider varying sentence openings where it improves "
                        "flow, without changing emphasis or meaning."
                    ),
                    "evidence": {"opening": opening, "count": count},
                }
            )

    lower_text = text.casefold()
    transition_counts = {
        phrase: len(re.findall(r"\b" + re.escape(phrase) + r"\b", lower_text))
        for phrase in _TRANSITIONS
    }
    overused_transitions = {
        phrase: count for phrase, count in transition_counts.items() if count >= 3
    }
    if overused_transitions:
        findings.append(
            {
                "category": "transitions",
                "title": "Frequently repeated transition",
                "reason": (
                    "One or more transition words occur at least three times."
                ),
                "suggestion": (
                    "Keep transitions that clarify relationships and vary or "
                    "remove only those that feel repetitive."
                ),
                "evidence": overused_transitions,
            }
        )

    filler_counts = {
        phrase: len(re.findall(r"\b" + re.escape(phrase) + r"\b", lower_text))
        for phrase in _FILLER_PHRASES
    }
    used_fillers = {phrase: count for phrase, count in filler_counts.items() if count}
    if used_fillers:
        findings.append(
            {
                "category": "filler",
                "title": "Possible filler phrasing",
                "reason": "Common filler wording was found in the text.",
                "suggestion": (
                    "Check whether each phrase adds meaning; remove it only "
                    "when the sentence remains accurate and clear."
                ),
                "evidence": used_fillers,
            }
        )

    long_sentences = [
        {"sentence": sentence, "word_count": length}
        for sentence, length in zip(sentences, sentence_lengths)
        if length > 30
    ]
    if long_sentences:
        findings.append(
            {
                "category": "clarity",
                "title": "Long sentence may be difficult to follow",
                "reason": (
                    "A sentence contains more than 30 words, which can make "
                    "its structure harder to follow."
                ),
                "suggestion": (
                    "Consider splitting or restructuring it while retaining "
                    "qualifications, citations, and the original claim."
                ),
                "evidence": [
                    item["word_count"] for item in long_sentences[:5]
                ],
            }
        )

    variation = None
    if len(sentence_lengths) >= 2:
        average_length = sum(sentence_lengths) / len(sentence_lengths)
        deviation = math.sqrt(
            sum((length - average_length) ** 2 for length in sentence_lengths)
            / len(sentence_lengths)
        )
        variation = round(deviation / average_length, 2) if average_length else 0
    if len(sentence_lengths) >= 4 and variation is not None and variation < 0.2:
        findings.append(
            {
                "category": "sentence_variation",
                "title": "Sentence lengths are similar",
                "reason": (
                    "The local length-variation estimate is low across at "
                    "least four sentences."
                ),
                "suggestion": (
                    "Review the rhythm and vary sentence length only where "
                    "it supports emphasis and readability."
                ),
                "evidence": {"variation_coefficient": variation},
            }
        )

    is_english = language.strip().casefold().startswith("english")
    readability_score = _flesch_score(sentences, words) if is_english else None
    if readability_score is not None and readability_score < 50:
        findings.append(
            {
                "category": "readability",
                "title": "Readability estimate is relatively low",
                "reason": (
                    "A rough English readability formula produced a lower "
                    "score; this is only an approximate signal."
                ),
                "suggestion": (
                    "Review long or dense sentences for opportunities to "
                    "improve clarity without removing necessary detail."
                ),
                "evidence": {"flesch_reading_ease_estimate": readability_score},
            }
        )

    missing_transition_count = sum(
        not any(
            paragraph.casefold().startswith(transition)
            for transition in _PARAGRAPH_TRANSITIONS
        )
        for paragraph in paragraphs[1:]
    )
    paragraph_flow_status = (
        "review_suggested"
        if len(paragraphs) >= 3 and missing_transition_count == len(paragraphs) - 1
        else "no_obvious_signal"
    )
    if paragraph_flow_status == "review_suggested":
        findings.append(
            {
                "category": "paragraph_flow",
                "title": "Paragraph transitions may merit review",
                "reason": (
                    "No common transition marker was detected at the start "
                    "of the later paragraphs."
                ),
                "suggestion": (
                    "Check whether each paragraph follows logically from the "
                    "previous one; add a transition only where it helps."
                ),
                "evidence": {"later_paragraphs_checked": len(paragraphs) - 1},
            }
        )

    return {
        "analysis_type": "local_heuristic",
        "disclaimer": (
            "These are non-definitive writing-quality signals. They do not "
            "detect AI authorship, verify facts, or assess plagiarism."
        ),
        "summary": {
            "word_count": len(words),
            "sentence_count": len(sentences),
            "paragraph_count": len(paragraphs),
            "estimated_reading_time_minutes": (
                round(len(words) / 200.0, 1) if words else 0.0
            ),
        },
        "metrics": {
            "sentence_length_variation_coefficient": variation,
            "readability": {
                "status": "estimate" if is_english else "not_available_for_language",
                "formula": "Flesch Reading Ease (approximate)" if is_english else None,
                "score": readability_score,
                "language": language,
            },
            "paragraph_flow": {
                "status": paragraph_flow_status,
                "later_paragraphs_without_common_transition": missing_transition_count,
            },
        },
        "findings": findings,
        "advisory_note": (
            "Review each signal in context. Suggestions are not corrections "
            "and must not override the author's meaning or attribution."
        ),
    }


def citation_guidance(text):
    """Return deterministic citation-needs advice; never generate references."""
    return {
        "status": "advisory_only",
        "advisory_only": True,
        "findings": _citation_advice(text),
        "message": (
            "These local signals cannot verify claims, citations, or sources. "
            "No references are generated."
        ),
    }
