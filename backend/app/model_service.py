from datetime import datetime, timezone
import json
import os
from pathlib import Path
import threading
from typing import Dict, List, Optional, Tuple

import joblib
import numpy as np
import pandas as pd
from safetensors.torch import load_file
from sklearn.metrics import accuracy_score, precision_recall_fscore_support
from sklearn.model_selection import train_test_split
import torch
from transformers import AutoConfig, AutoModelForSequenceClassification, AutoTokenizer

from .preprocessing import (
    build_explanation,
    clean_text,
    clean_text_preserve_case,
    detect_language,
    infer_emotion,
)
from .schemas import (
    AnalyzeResponse,
    ConfidenceBreakdown,
    EvalDatasetId,
    ModelComparisonResponse,
    ModelEvaluationMetric,
    ModelId,
    ModelStatus,
    SentimentLabel,
)

ROOT_DIR = Path(__file__).resolve().parents[2]
MODELS_DIR = Path(os.environ.get('MIXMIND_MODELS_DIR', ROOT_DIR / 'models'))
CLEANED_DATASET_PATH = ROOT_DIR / 'datasets' / 'processed' / 'cleaned_sentiment_dataset.csv'
COMBINED_DATASET_PATH = ROOT_DIR / 'datasets' / 'processed' / 'combined_cleaned_sentiment_dataset.csv'
CACHE_DIR = ROOT_DIR / 'backend' / '.cache'

XLMR_LARGE_DIR = MODELS_DIR / 'xlmr_large_model'
XLMR_SINHALA_DIR = MODELS_DIR / 'xlmr_sinhala_model'
SVM_PATH = MODELS_DIR / 'best_linear_svm.pkl'
BEST_VEC_PATH = MODELS_DIR / 'best_tfidf_vectorizer.pkl'
WNB_PATH = MODELS_DIR / 'weighted_nb.pkl'
VEC_PATH = MODELS_DIR / 'tfidf_vectorizer.pkl'

CANONICAL_LABELS: Tuple[SentimentLabel, ...] = (
    'Positive',
    'Negative',
    'Neutral',
)


def read_dataset_csv(path: Path) -> pd.DataFrame:
    return pd.read_csv(path, encoding='utf-8-sig', encoding_errors='replace', dtype=str)


def _softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=-1, keepdims=True)
    exps = np.exp(shifted)
    return exps / np.sum(exps, axis=-1, keepdims=True)


def _normalize_percentages(probs: Dict[SentimentLabel, float]) -> ConfidenceBreakdown:
    """Renormalize over 3 classes and round to 1 decimal place summing to 100.0."""
    total = sum(max(0.0, float(probs.get(k, 0.0))) for k in CANONICAL_LABELS)
    divisor = total if total > 0 else 1.0
    rounded = {
        k: round((max(0.0, float(probs.get(k, 0.0))) / divisor) * 100.0, 1)
        for k in CANONICAL_LABELS
    }
    diff = round(100.0 - sum(rounded.values()), 1)
    if diff != 0.0:
        top_key = max(CANONICAL_LABELS, key=lambda k: rounded[k])
        rounded[top_key] = round(max(0.0, rounded[top_key] + diff), 1)
    return ConfidenceBreakdown(**rounded)


class MixMindModelService:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.device = 'cuda' if torch.cuda.is_available() else 'cpu'
        self._hf_models: Dict[str, Tuple[AutoTokenizer, AutoModelForSequenceClassification]] = {}
        self._svm_model = None
        self._best_vec = None
        self._nb_model = None
        self._nb_vec = None

    def _load_hf_model(
        self, key: str, model_dir: Path
    ) -> Tuple[AutoTokenizer, AutoModelForSequenceClassification]:
        if key in self._hf_models:
            return self._hf_models[key]
        with self._lock:
            if key in self._hf_models:
                return self._hf_models[key]
            if not model_dir.exists():
                raise FileNotFoundError(f'Model directory not found: {model_dir}')
            tokenizer = AutoTokenizer.from_pretrained(str(model_dir), local_files_only=True)
            standard_weights = model_dir / 'model.safetensors'
            alt_weights = model_dir / 'model-001.safetensors'
            if standard_weights.exists() or (model_dir / 'pytorch_model.bin').exists():
                model = AutoModelForSequenceClassification.from_pretrained(
                    str(model_dir), local_files_only=True
                )
            elif alt_weights.exists():
                cfg = AutoConfig.from_pretrained(str(model_dir), local_files_only=True)
                model = AutoModelForSequenceClassification.from_config(cfg)
                state_dict = load_file(str(alt_weights))
                model.load_state_dict(state_dict, strict=True)
            else:
                raise FileNotFoundError(f'No model weights found in {model_dir}')

            model.to(self.device)
            model.eval()
            self._hf_models[key] = (tokenizer, model)
            return tokenizer, model

    def load_xlmr_large(self) -> None:
        self._load_hf_model('xlmr_large', XLMR_LARGE_DIR)

    def load_xlmr_sinhala(self) -> None:
        self._load_hf_model('xlmr_sinhala', XLMR_SINHALA_DIR)

    def load_svm(self) -> None:
        if self._svm_model is not None and self._best_vec is not None:
            return
        with self._lock:
            if self._svm_model is not None and self._best_vec is not None:
                return
            if not SVM_PATH.exists() or not BEST_VEC_PATH.exists():
                raise FileNotFoundError('SVM model or TF-IDF vectorizer file not found')
            self._svm_model = joblib.load(SVM_PATH)
            self._best_vec = joblib.load(BEST_VEC_PATH)

    def load_nb(self) -> None:
        if self._nb_model is not None and self._nb_vec is not None:
            return
        with self._lock:
            if self._nb_model is not None and self._nb_vec is not None:
                return
            if not WNB_PATH.exists() or not VEC_PATH.exists():
                raise FileNotFoundError('Weighted NB model or TF-IDF vectorizer file not found')
            self._nb_model = joblib.load(WNB_PATH)
            self._nb_vec = joblib.load(VEC_PATH)

    @staticmethod
    def _has_hf_weights(model_dir: Path) -> bool:
        if not model_dir.exists():
            return False
        return (
            (model_dir / 'model.safetensors').exists()
            or (model_dir / 'model-001.safetensors').exists()
            or (model_dir / 'pytorch_model.bin').exists()
        )

    def warmup(self) -> None:
        if self._has_hf_weights(XLMR_SINHALA_DIR):
            self.load_xlmr_sinhala()
        if self._has_hf_weights(XLMR_LARGE_DIR):
            self.load_xlmr_large()
        if SVM_PATH.exists() and BEST_VEC_PATH.exists():
            self.load_svm()
        if WNB_PATH.exists() and VEC_PATH.exists():
            self.load_nb()

    @property
    def xlmr_large_loaded(self) -> bool:
        return 'xlmr_large' in self._hf_models

    @property
    def xlmr_sinhala_loaded(self) -> bool:
        return 'xlmr_sinhala' in self._hf_models

    @property
    def svm_loaded(self) -> bool:
        return self._svm_model is not None and self._best_vec is not None

    @property
    def nb_loaded(self) -> bool:
        return self._nb_model is not None and self._nb_vec is not None

    def get_model_statuses(self) -> List[ModelStatus]:
        xlmr_large_ready = self._has_hf_weights(XLMR_LARGE_DIR)
        xlmr_sinhala_ready = self._has_hf_weights(XLMR_SINHALA_DIR)
        return [
            ModelStatus(
                id='xlmr_large',
                name='XLM-R Large',
                available=xlmr_large_ready,
                classes_count=3,
                path=str(XLMR_LARGE_DIR) if xlmr_large_ready else None,
                note='24-layer XLM-RoBERTa Large transformer (Positive, Neutral, Negative).',
            ),
            ModelStatus(
                id='xlmr_sinhala',
                name='XLM-R Sinhala',
                available=xlmr_sinhala_ready,
                classes_count=3,
                path=str(XLMR_SINHALA_DIR) if xlmr_sinhala_ready else None,
                note='Fine-tuned Sinhala XLM-RoBERTa model (Positive, Neutral, Negative).',
            ),
            ModelStatus(
                id='svm',
                name='TF-IDF + Linear SVM',
                available=SVM_PATH.exists() and BEST_VEC_PATH.exists(),
                classes_count=3,
                path=str(SVM_PATH) if SVM_PATH.exists() else None,
                note='Tuned LinearSVC classifier with TF-IDF n-grams.',
            ),
            ModelStatus(
                id='nb',
                name='Weighted Naive Bayes',
                available=WNB_PATH.exists() and VEC_PATH.exists(),
                classes_count=3,
                path=str(WNB_PATH) if WNB_PATH.exists() else None,
                note='MultinomialNB classifier with class-balanced priors.',
            ),
        ]

    def _predict_hf_batch(
        self, key: str, model_dir: Path, texts: List[str], batch_size: int = 16
    ) -> List[Dict[SentimentLabel, float]]:
        tokenizer, model = self._load_hf_model(key, model_dir)
        id2label = model.config.id2label
        results: List[Dict[SentimentLabel, float]] = []

        for start in range(0, len(texts), batch_size):
            batch_texts = [
                clean_text_preserve_case(t) for t in texts[start : start + batch_size]
            ]
            encoded = tokenizer(
                batch_texts,
                padding=True,
                truncation=True,
                max_length=256,
                return_tensors='pt',
            )
            encoded = {k: v.to(self.device) for k, v in encoded.items()}
            with torch.no_grad():
                outputs = model(**encoded)
                probs = torch.softmax(outputs.logits, dim=-1).cpu().numpy()

            for row_probs in probs:
                prob_map: Dict[SentimentLabel, float] = {
                    'Positive': 0.0,
                    'Negative': 0.0,
                    'Neutral': 0.0,
                }
                for idx, val in enumerate(row_probs):
                    label = id2label.get(idx) or id2label.get(str(idx))
                    if label in prob_map:
                        prob_map[label] = float(val)
                results.append(prob_map)

        return results

    def _predict_svm_batch(self, texts: List[str]) -> List[Dict[SentimentLabel, float]]:
        self.load_svm()
        assert self._svm_model is not None
        assert self._best_vec is not None

        cleaned = [clean_text(t) for t in texts]
        features = self._best_vec.transform(cleaned)
        scores = self._svm_model.decision_function(features)
        if scores.ndim == 1:
            scores = np.column_stack([-scores, scores])
        probs = _softmax(scores)
        classes = list(self._svm_model.classes_)

        results: List[Dict[SentimentLabel, float]] = []
        for row_probs in probs:
            prob_map: Dict[SentimentLabel, float] = {
                'Positive': 0.0,
                'Negative': 0.0,
                'Neutral': 0.0,
            }
            for cls_name, val in zip(classes, row_probs):
                if cls_name in prob_map:
                    prob_map[cls_name] = float(val)
            results.append(prob_map)
        return results

    def _predict_nb_batch(self, texts: List[str]) -> List[Dict[SentimentLabel, float]]:
        self.load_nb()
        assert self._nb_model is not None
        assert self._nb_vec is not None

        cleaned = [clean_text(t) for t in texts]
        features = self._nb_vec.transform(cleaned)
        probs = self._nb_model.predict_proba(features)
        classes = list(self._nb_model.classes_)

        results: List[Dict[SentimentLabel, float]] = []
        for row_probs in probs:
            prob_map: Dict[SentimentLabel, float] = {
                'Positive': 0.0,
                'Negative': 0.0,
                'Neutral': 0.0,
            }
            for cls_name, val in zip(classes, row_probs):
                if cls_name in prob_map:
                    prob_map[cls_name] = float(val)
            results.append(prob_map)
        return results

    def predict_batch(
        self,
        items: List[Tuple[str, str, Optional[str]]],
        model_id: ModelId = 'xlmr_large',
        emotion_enabled: bool = True,
    ) -> Tuple[List[AnalyzeResponse], str]:
        texts = [item[0] for item in items]

        if model_id == 'xlmr_large':
            prob_maps = self._predict_hf_batch('xlmr_large', XLMR_LARGE_DIR, texts)
            active_model = 'xlmr_large_model'
        elif model_id == 'xlmr_sinhala':
            prob_maps = self._predict_hf_batch('xlmr_sinhala', XLMR_SINHALA_DIR, texts)
            active_model = 'xlmr_sinhala_model'
        elif model_id == 'svm':
            prob_maps = self._predict_svm_batch(texts)
            active_model = 'best_linear_svm'
        else:
            prob_maps = self._predict_nb_batch(texts)
            active_model = 'weighted_nb'

        responses: List[AnalyzeResponse] = []
        for idx, ((raw_text, source, explicit_lang), prob_map) in enumerate(
            zip(items, prob_maps), start=1
        ):
            breakdown = _normalize_percentages(prob_map)
            sentiment: SentimentLabel = max(
                CANONICAL_LABELS, key=lambda label: getattr(breakdown, label)
            )
            confidence = getattr(breakdown, sentiment)
            language = explicit_lang or detect_language(raw_text)
            emotion = infer_emotion(raw_text, sentiment, emotion_enabled)

            responses.append(
                AnalyzeResponse(
                    id=str(idx).zfill(4),
                    comment=raw_text,
                    source=source,
                    language=language,
                    sentiment=sentiment,
                    emotion=emotion,
                    confidence=confidence,
                    breakdown=breakdown,
                    explanation=build_explanation(sentiment),
                    model=model_id,
                    active_model_used=active_model,
                )
            )

        return responses, active_model

    def get_dataset_path(self, dataset_id: EvalDatasetId) -> Path:
        if dataset_id == 'combined' and COMBINED_DATASET_PATH.exists():
            return COMBINED_DATASET_PATH
        return CLEANED_DATASET_PATH

    def get_or_run_evaluation(
        self,
        sample_size: int = 200,
        dataset_id: EvalDatasetId = 'combined',
        force_recompute: bool = False,
    ) -> ModelComparisonResponse:
        cache_path = CACHE_DIR / f'model_evaluation_3class_{dataset_id}.json'
        if not force_recompute and cache_path.exists():
            try:
                data = json.loads(cache_path.read_text(encoding='utf-8'))
                return ModelComparisonResponse(**data)
            except Exception:
                pass

        dataset_path = self.get_dataset_path(dataset_id)
        if not dataset_path.exists():
            raise FileNotFoundError(f'Dataset not found: {dataset_path}')

        df = read_dataset_csv(dataset_path).dropna(subset=['Sentence', 'Sentiment'])
        df = df[df['Sentiment'].isin(CANONICAL_LABELS)]
        X = df['Sentence'].astype(str).tolist()
        y = df['Sentiment'].astype(str).tolist()

        _, X_test, _, y_test = train_test_split(
            X, y, test_size=0.2, random_state=42, stratify=y
        )

        eval_size = min(sample_size, len(X_test))
        if eval_size < len(X_test):
            _, X_eval, _, y_eval = train_test_split(
                X_test, y_test, test_size=eval_size, random_state=42, stratify=y_test
            )
        else:
            X_eval, y_eval = X_test, y_test

        def score_preds(preds: List[str]) -> Tuple[float, float, float, float]:
            acc = accuracy_score(y_eval, preds)
            p, r, f1, _ = precision_recall_fscore_support(
                y_eval, preds, average='weighted', zero_division=0
            )
            return (
                round(acc * 100, 1),
                round(p * 100, 1),
                round(r * 100, 1),
                round(f1 * 100, 1),
            )

        eval_items = [(t, 'Eval', None) for t in X_eval]

        large_res, _ = self.predict_batch(
            eval_items, model_id='xlmr_large', emotion_enabled=False
        )
        large_scores = score_preds([r.sentiment for r in large_res])

        sinhala_res, _ = self.predict_batch(
            eval_items, model_id='xlmr_sinhala', emotion_enabled=False
        )
        sinhala_scores = score_preds([r.sentiment for r in sinhala_res])

        svm_res, _ = self.predict_batch(
            eval_items, model_id='svm', emotion_enabled=False
        )
        svm_scores = score_preds([r.sentiment for r in svm_res])

        nb_res, _ = self.predict_batch(
            eval_items, model_id='nb', emotion_enabled=False
        )
        nb_scores = score_preds([r.sentiment for r in nb_res])

        metrics = [
            ModelEvaluationMetric(
                id='xlmr_large',
                name='XLM-R Large',
                short_name='XLM-R Large',
                accuracy=large_scores[0],
                precision=large_scores[1],
                recall=large_scores[2],
                f1=large_scores[3],
                color='#a87c56',
                rationale=(
                    '24-layer XLM-RoBERTa Large transformer (xlmr_large_model) trained on '
                    '3-class Sinhala–English sentiment classification.'
                ),
            ),
            ModelEvaluationMetric(
                id='xlmr_sinhala',
                name='XLM-R Sinhala',
                short_name='XLM-R Sinhala',
                accuracy=sinhala_scores[0],
                precision=sinhala_scores[1],
                recall=sinhala_scores[2],
                f1=sinhala_scores[3],
                color='#8ec5ff',
                rationale=(
                    'Fine-tuned Sinhala XLM-RoBERTa model (xlmr_sinhala_model) tailored for '
                    'Sinhala script and Sinhala–English code-mixed sentiment.'
                ),
            ),
            ModelEvaluationMetric(
                id='svm',
                name='TF-IDF + SVM',
                short_name='SVM',
                accuracy=svm_scores[0],
                precision=svm_scores[1],
                recall=svm_scores[2],
                f1=svm_scores[3],
                color='#70533f',
                rationale=(
                    'Tuned LinearSVC classifier (best_linear_svm.pkl) using TF-IDF n-grams '
                    'over preprocessed Romanized Sinhala and English tokens.'
                ),
            ),
            ModelEvaluationMetric(
                id='nb',
                name='Weighted Naive Bayes',
                short_name='Weighted NB',
                accuracy=nb_scores[0],
                precision=nb_scores[1],
                recall=nb_scores[2],
                f1=nb_scores[3],
                color='#3b2418',
                rationale=(
                    'Class-weighted Multinomial Naive Bayes baseline (weighted_nb.pkl) '
                    'providing fast probabilistic scoring.'
                ),
            ),
        ]
        metrics.sort(key=lambda m: m.f1, reverse=True)

        payload = ModelComparisonResponse(
            dataset_id=dataset_id,
            dataset_name=dataset_path.name,
            total_dataset_rows=len(df),
            split_description=f'Stratified 80/20 split · {eval_size} held-out test rows',
            evaluated_sample_size=eval_size,
            classes_count=3,
            evaluated_at=datetime.now(timezone.utc).isoformat(),
            models=metrics,
        )

        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        cache_path.write_text(payload.model_dump_json(indent=2), encoding='utf-8')
        return payload


model_service = MixMindModelService()
