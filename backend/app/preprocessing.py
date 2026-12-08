import re
from collections import Counter
from typing import Iterable, List, Tuple

from .schemas import SentimentLabel, TermCount

SINHALA_TRANSLIT_WORDS = {
    'eka', 'nam', 'supiri', 'hari', 'ada', 'ta', 'thiyenawa', 'godak',
    'hondai', 'aparade', 'patta', 'lassanai', 'heta', 'karanawa', 'una',
    'na', 'eth', 'madi', 'wadak', 'me', 'oyata', 'api', 'mage', 'ekak',
    'salli', 'eka', 'wada', 'karanna', 'denawa', 'ganna', 'mokada', 'neda',
}

STOPWORDS = {
    'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'to', 'of', 'and',
    'in', 'that', 'it', 'for', 'on', 'with', 'as', 'at', 'by', 'this', 'but',
    'or', 'not', 'eka', 'nam', 'me', 'ta', 'wa', 'hari', 'godak', 'tikak',
    'eth', 'namuth', 'url',
}

POSITIVE_WORDS = {
    'supiri', 'patta', 'hondai', 'lassanai', 'great', 'good', 'love',
    'amazing', 'awesome', 'best', 'worth', 'excellent', 'nice', 'happy',
    'super', 'perfect', 'thanks',
}

NEGATIVE_WORDS = {
    'weak', 'aparade', 'bad', 'poor', 'disappointed', 'upset', 'late',
    'slow', 'worst', 'terrible', 'hate', 'madi', 'broken', 'waste', 'fail',
    'horrible', 'issue', 'problem',
}

EMOTION_KEYWORDS = {
    'Anger': {'angry', 'hate', 'furious', 'aparade', 'worst', 'horrible', 'scam'},
    'Sadness': {'sad', 'upset', 'cry', 'sorry', 'miss', 'duka'},
    'Fear': {'fear', 'scared', 'afraid', 'worry', 'worried', 'baya'},
    'Disappointment': {'weak', 'poor', 'bad', 'slow', 'late', 'disappointed', 'madi'},
    'Happiness': {'supiri', 'patta', 'hondai', 'lassanai', 'love', 'great', 'good', 'happy', 'awesome', 'best'},
}


def clean_text(text: str) -> str:
    """Clean text matching the training preprocessing notebook."""
    cleaned = str(text).lower()
    cleaned = re.sub(r'https?://\S+|www\.\S+', ' URL ', cleaned)
    cleaned = re.sub(r'<[^>]+>', ' ', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned)
    return cleaned.strip()


def clean_text_preserve_case(text: str) -> str:
    """Lightly normalize URLs/HTML/spaces while preserving casing for XLM-R."""
    cleaned = str(text)
    cleaned = re.sub(r'https?://\S+|www\.\S+', ' URL ', cleaned)
    cleaned = re.sub(r'<[^>]+>', ' ', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned)
    return cleaned.strip()


def detect_language(text: str) -> str:
    """Detect whether the comment is Sinhala, English, or code-mixed."""
    has_sinhala_script = bool(re.search(r'[\u0D80-\u0DFF]', text))
    tokens = [t for t in re.split(r'[^a-z0-9]+', text.lower()) if t]
    sinhala_hits = sum(1 for t in tokens if t in SINHALA_TRANSLIT_WORDS)

    if has_sinhala_script and tokens:
        return 'Sinhala–English'
    if has_sinhala_script:
        return 'Sinhala'
    if sinhala_hits >= 1 and len(tokens) > sinhala_hits:
        return 'Sinhala–English'
    if sinhala_hits >= 1:
        return 'Sinhala transliteration'
    return 'English'


def infer_emotion(text: str, sentiment: SentimentLabel, enabled: bool) -> str:
    """Optional beta emotion tag derived from sentiment and lexical cues."""
    if not enabled or sentiment == 'Neutral':
        return 'Not detected'

    tokens = set(re.split(r'[^a-z0-9]+', text.lower()))
    if sentiment == 'Positive':
        return 'Happiness'

    for emotion in ('Anger', 'Sadness', 'Fear', 'Disappointment'):
        if tokens & EMOTION_KEYWORDS[emotion]:
            return emotion
    return 'Disappointment'


def build_explanation(sentiment: SentimentLabel) -> str:
    if sentiment == 'Positive':
        return 'Expresses positive sentiment and appreciation.'
    if sentiment == 'Negative':
        return 'Expresses dissatisfaction or negative criticism.'
    return 'A balanced or informational comment without strong polarity.'


def extract_top_terms(
    items: Iterable[Tuple[str, SentimentLabel]],
    target_sentiment: SentimentLabel,
    limit: int = 5,
) -> List[TermCount]:
    counter: Counter[str] = Counter()
    preferred = POSITIVE_WORDS if target_sentiment == 'Positive' else NEGATIVE_WORDS

    for text, sentiment in items:
        if sentiment != target_sentiment:
            continue
        tokens = [
            t
            for t in re.split(r'[^a-z0-9]+', text.lower())
            if len(t) >= 3 and t not in STOPWORDS
        ]
        for tok in tokens:
            if tok in preferred:
                counter[tok] += 1

    # Fall back to all non-stopword tokens if no curated terms matched
    if not counter:
        for text, sentiment in items:
            if sentiment != target_sentiment:
                continue
            tokens = [
                t
                for t in re.split(r'[^a-z0-9]+', text.lower())
                if len(t) >= 3 and t not in STOPWORDS
            ]
            counter.update(tokens)

    return [
        TermCount(rank=idx + 1, term=term, count=count)
        for idx, (term, count) in enumerate(counter.most_common(limit))
    ]
