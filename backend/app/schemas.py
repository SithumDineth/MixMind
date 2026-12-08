from typing import List, Literal, Optional
from pydantic import BaseModel, Field

SentimentLabel = Literal['Positive', 'Negative', 'Neutral']
ModelId = Literal['xlmr_large', 'xlmr_sinhala', 'svm', 'nb']
EvalDatasetId = Literal['combined', 'cleaned']


class ConfidenceBreakdown(BaseModel):
    Positive: float
    Negative: float
    Neutral: float


class AnalyzeRequest(BaseModel):
    comment: str = Field(..., min_length=1, max_length=2000)
    model: ModelId = 'xlmr_large'
    emotion_enabled: bool = True
    source: str = 'Manual'


class AnalyzeResponse(BaseModel):
    id: str
    comment: str
    source: str
    language: str
    sentiment: SentimentLabel
    emotion: str
    confidence: float
    breakdown: ConfidenceBreakdown
    explanation: str
    model: ModelId
    active_model_used: str


class BatchCommentItem(BaseModel):
    comment: str
    source: str = 'CSV'
    language: Optional[str] = None


class BatchAnalyzeRequest(BaseModel):
    comments: List[BatchCommentItem] = Field(..., min_length=1)
    model: ModelId = 'xlmr_large'
    emotion_enabled: bool = True


class SentimentStat(BaseModel):
    count: int
    percent: float


class TermCount(BaseModel):
    rank: int
    term: str
    count: int


class DatasetStats(BaseModel):
    total: int
    Positive: SentimentStat
    Negative: SentimentStat
    Neutral: SentimentStat


class BatchAnalyzeResponse(BaseModel):
    model: ModelId
    active_model_used: str
    stats: DatasetStats
    top_positive_terms: List[TermCount]
    top_negative_terms: List[TermCount]
    results: List[AnalyzeResponse]


class CsvAnalyzeResponse(BatchAnalyzeResponse):
    filename: str
    size_bytes: int
    detected_rows: int
    valid_count: int
    skipped_count: int
    columns: List[str]
    selected_column: str


class ModelStatus(BaseModel):
    id: ModelId
    name: str
    available: bool
    classes_count: int
    path: Optional[str] = None
    note: str


class HealthResponse(BaseModel):
    status: str
    device: str
    xlmr_large_loaded: bool
    xlmr_sinhala_loaded: bool
    svm_loaded: bool
    nb_loaded: bool
    models: List[ModelStatus]


class ModelEvaluationMetric(BaseModel):
    id: ModelId
    name: str
    short_name: str
    accuracy: float
    precision: float
    recall: float
    f1: float
    color: str
    rationale: str


class ModelComparisonResponse(BaseModel):
    dataset_id: EvalDatasetId
    dataset_name: str
    total_dataset_rows: int
    split_description: str
    evaluated_sample_size: int
    classes_count: int
    evaluated_at: str
    models: List[ModelEvaluationMetric]


class EvaluateModelsRequest(BaseModel):
    sample_size: int = Field(default=200, ge=40, le=1000)
    dataset_id: EvalDatasetId = 'combined'


class LoadProjectDatasetRequest(BaseModel):
    limit: int = Field(default=100, ge=10, le=500)
    model: ModelId = 'xlmr_large'
    emotion_enabled: bool = True
    dataset_id: EvalDatasetId = 'combined'


class LatestDatasetResponse(BaseModel):
    available: bool
    dataset: Optional[CsvAnalyzeResponse] = None
