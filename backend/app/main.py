from contextlib import asynccontextmanager
import io
import json
from pathlib import Path
from typing import List, Optional, Tuple

import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from .model_service import CACHE_DIR, model_service, read_dataset_csv
from .preprocessing import extract_top_terms
from .schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    BatchAnalyzeRequest,
    BatchAnalyzeResponse,
    CsvAnalyzeResponse,
    DatasetStats,
    EvalDatasetId,
    EvaluateModelsRequest,
    HealthResponse,
    LatestDatasetResponse,
    LoadProjectDatasetRequest,
    ModelComparisonResponse,
    ModelId,
    ModelStatus,
    SentimentLabel,
    SentimentStat,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    model_service.warmup()
    yield


app = FastAPI(
    title='MixMind API',
    description='Sinhala–English sentiment analysis backend powered by XLM-R Large and XLM-R Sinhala.',
    version='1.2.0',
    lifespan=lifespan,
    telemetry={
        'tracing': False,
        'metrics': False,
        'logs': False,
        'operation_spans': False,
    },
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:4173',
        'http://127.0.0.1:4173',
        '*',
    ],
    allow_credentials=True,
    allow_methods=['*'],
    allow_headers=['*'],
)


LATEST_CSV_CACHE_PATH: Path = CACHE_DIR / 'latest_csv_analysis.json'


def _save_latest_csv_analysis(payload: CsvAnalyzeResponse) -> None:
    try:
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        tmp_path = LATEST_CSV_CACHE_PATH.with_suffix('.tmp')
        tmp_path.write_text(
            json.dumps(payload.model_dump(), ensure_ascii=False),
            encoding='utf-8',
        )
        tmp_path.replace(LATEST_CSV_CACHE_PATH)
    except Exception:
        pass


def _load_latest_csv_analysis() -> Optional[CsvAnalyzeResponse]:
    if not LATEST_CSV_CACHE_PATH.exists():
        return None
    try:
        raw = json.loads(LATEST_CSV_CACHE_PATH.read_text(encoding='utf-8'))
        return CsvAnalyzeResponse.model_validate(raw)
    except Exception:
        return None


def _compute_stats(results: List[AnalyzeResponse]) -> DatasetStats:
    total = len(results)
    divisor = total if total > 0 else 1

    def stat_for(label: SentimentLabel) -> SentimentStat:
        cnt = sum(1 for r in results if r.sentiment == label)
        return SentimentStat(count=cnt, percent=round((cnt / divisor) * 100.0, 1))

    return DatasetStats(
        total=total,
        Positive=stat_for('Positive'),
        Negative=stat_for('Negative'),
        Neutral=stat_for('Neutral'),
    )


@app.get('/api/health', response_model=HealthResponse)
def health_check() -> HealthResponse:
    return HealthResponse(
        status='ok',
        device=model_service.device,
        xlmr_large_loaded=model_service.xlmr_large_loaded,
        xlmr_sinhala_loaded=model_service.xlmr_sinhala_loaded,
        svm_loaded=model_service.svm_loaded,
        nb_loaded=model_service.nb_loaded,
        models=model_service.get_model_statuses(),
    )


@app.get('/api/models', response_model=List[ModelStatus])
def list_models() -> List[ModelStatus]:
    return model_service.get_model_statuses()


@app.get('/api/model-comparison', response_model=ModelComparisonResponse)
def get_model_comparison(
    dataset_id: EvalDatasetId = Query(default='combined'),
) -> ModelComparisonResponse:
    return model_service.get_or_run_evaluation(
        sample_size=200, dataset_id=dataset_id, force_recompute=False
    )


@app.post('/api/model-comparison/run', response_model=ModelComparisonResponse)
def run_model_comparison(payload: EvaluateModelsRequest) -> ModelComparisonResponse:
    return model_service.get_or_run_evaluation(
        sample_size=payload.sample_size,
        dataset_id=payload.dataset_id,
        force_recompute=True,
    )


@app.post('/api/analyze', response_model=AnalyzeResponse)
def analyze_single(payload: AnalyzeRequest) -> AnalyzeResponse:
    text = payload.comment.strip()
    if not text:
        raise HTTPException(status_code=400, detail='Comment must not be empty.')

    results, _ = model_service.predict_batch(
        [(text, payload.source, None)],
        model_id=payload.model,
        emotion_enabled=payload.emotion_enabled,
    )
    return results[0]


@app.post('/api/analyze-batch', response_model=BatchAnalyzeResponse)
def analyze_batch(payload: BatchAnalyzeRequest) -> BatchAnalyzeResponse:
    items: List[Tuple[str, str, str | None]] = []
    for item in payload.comments:
        cleaned = item.comment.strip()
        if cleaned:
            items.append((cleaned, item.source or 'CSV', item.language))

    if not items:
        raise HTTPException(status_code=400, detail='No non-empty comments provided.')

    results, active_model = model_service.predict_batch(
        items,
        model_id=payload.model,
        emotion_enabled=payload.emotion_enabled,
    )
    pairs = [(r.comment, r.sentiment) for r in results]

    return BatchAnalyzeResponse(
        model=payload.model,
        active_model_used=active_model,
        stats=_compute_stats(results),
        top_positive_terms=extract_top_terms(pairs, 'Positive'),
        top_negative_terms=extract_top_terms(pairs, 'Negative'),
        results=results,
    )


@app.post('/api/dataset/load-project', response_model=CsvAnalyzeResponse)
def load_project_dataset(payload: LoadProjectDatasetRequest) -> CsvAnalyzeResponse:
    dataset_path = model_service.get_dataset_path(payload.dataset_id)
    if not dataset_path.exists():
        raise HTTPException(status_code=404, detail='Project dataset file not found.')

    df = read_dataset_csv(dataset_path)
    total_rows = len(df)
    subset = df.dropna(subset=['Sentence']).head(payload.limit)

    items: List[Tuple[str, str, str | None]] = [
        (str(row['Sentence']).strip(), 'Dataset', None)
        for _, row in subset.iterrows()
        if str(row['Sentence']).strip()
    ]

    results, active_model = model_service.predict_batch(
        items,
        model_id=payload.model,
        emotion_enabled=payload.emotion_enabled,
    )
    pairs = [(r.comment, r.sentiment) for r in results]

    response = CsvAnalyzeResponse(
        filename=dataset_path.name,
        size_bytes=dataset_path.stat().st_size,
        detected_rows=total_rows,
        valid_count=len(items),
        skipped_count=0,
        columns=[str(c) for c in df.columns],
        selected_column='Sentence',
        model=payload.model,
        active_model_used=active_model,
        stats=_compute_stats(results),
        top_positive_terms=extract_top_terms(pairs, 'Positive'),
        top_negative_terms=extract_top_terms(pairs, 'Negative'),
        results=results,
    )
    _save_latest_csv_analysis(response)
    return response


@app.get('/api/dataset/latest', response_model=LatestDatasetResponse)
def get_latest_dataset() -> LatestDatasetResponse:
    cached = _load_latest_csv_analysis()
    return LatestDatasetResponse(available=cached is not None, dataset=cached)


@app.delete('/api/dataset/latest')
def clear_latest_dataset() -> dict:
    if LATEST_CSV_CACHE_PATH.exists():
        LATEST_CSV_CACHE_PATH.unlink()
    return {'cleared': True}


@app.post('/api/analyze-csv', response_model=CsvAnalyzeResponse)
async def analyze_csv(
    file: UploadFile = File(...),
    comment_column: str = Form(default='comment'),
    model: ModelId = Form(default='xlmr_large'),
    emotion_enabled: bool = Form(default=True),
) -> CsvAnalyzeResponse:
    if not file.filename or not file.filename.lower().endswith('.csv'):
        raise HTTPException(status_code=400, detail='Only .csv files are supported.')

    raw_bytes = await file.read()
    if len(raw_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail='CSV file exceeds 10 MB limit.')

    try:
        df = pd.read_csv(
            io.BytesIO(raw_bytes),
            encoding='utf-8-sig',
            encoding_errors='replace',
            dtype=str,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f'Could not parse CSV: {exc}') from exc

    if df.empty or len(df.columns) == 0:
        raise HTTPException(status_code=400, detail='CSV file contains no rows or columns.')

    columns = [str(c) for c in df.columns]
    selected_col = comment_column if comment_column in columns else None
    if selected_col is None:
        selected_col = next(
            (c for c in columns if c.lower() in {'comment', 'sentence', 'text', 'review', 'body'}),
            columns[0],
        )

    source_col = next(
        (c for c in columns if c.lower() in {'source', 'platform', 'channel'}),
        None,
    )
    lang_col = next(
        (c for c in columns if c.lower() in {'language', 'lang'}),
        None,
    )

    detected_rows = len(df)
    items: List[Tuple[str, str, str | None]] = []
    skipped = 0

    for _, row in df.iterrows():
        raw_val = row.get(selected_col)
        text = '' if pd.isna(raw_val) else str(raw_val).strip()
        if not text:
            skipped += 1
            continue

        src = 'CSV'
        if source_col is not None and not pd.isna(row.get(source_col)):
            src = str(row.get(source_col)).strip() or 'CSV'

        lang = None
        if lang_col is not None and not pd.isna(row.get(lang_col)):
            lang = str(row.get(lang_col)).strip() or None

        items.append((text, src, lang))

    if not items:
        raise HTTPException(
            status_code=400,
            detail=f'Column "{selected_col}" contained no non-empty comments.',
        )

    results, active_model = model_service.predict_batch(
        items,
        model_id=model,
        emotion_enabled=emotion_enabled,
    )
    pairs = [(r.comment, r.sentiment) for r in results]

    response = CsvAnalyzeResponse(
        filename=file.filename,
        size_bytes=len(raw_bytes),
        detected_rows=detected_rows,
        valid_count=len(items),
        skipped_count=skipped,
        columns=columns,
        selected_column=selected_col,
        model=model,
        active_model_used=active_model,
        stats=_compute_stats(results),
        top_positive_terms=extract_top_terms(pairs, 'Positive'),
        top_negative_terms=extract_top_terms(pairs, 'Negative'),
        results=results,
    )
    _save_latest_csv_analysis(response)
    return response
