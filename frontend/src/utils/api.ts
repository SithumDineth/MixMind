import type {
  AnalyzedDataset,
  CommentAnalysis,
  EvalDatasetId,
  ModelComparisonData,
  ModelId,
  TermFrequency,
} from '../types/mixmind';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

interface ApiAnalyzeResponse {
  id: string;
  comment: string;
  source: string;
  language: string;
  sentiment: CommentAnalysis['sentiment'];
  emotion: string;
  confidence: number;
  breakdown: CommentAnalysis['breakdown'];
  explanation: string;
  model: ModelId;
  active_model_used: string;
}

interface ApiCsvAnalyzeResponse {
  filename: string;
  size_bytes: number;
  detected_rows: number;
  valid_count: number;
  skipped_count: number;
  columns: string[];
  selected_column: string;
  model: ModelId;
  active_model_used: string;
  top_positive_terms: TermFrequency[];
  top_negative_terms: TermFrequency[];
  results: ApiAnalyzeResponse[];
}

export interface HealthStatus {
  status: string;
  device: string;
  xlmr_large_loaded: boolean;
  xlmr_sinhala_loaded: boolean;
  svm_loaded: boolean;
  nb_loaded: boolean;
}

function mapAnalyzeResponse(item: ApiAnalyzeResponse): CommentAnalysis {
  return {
    id: item.id,
    comment: item.comment,
    source: item.source,
    language: item.language,
    sentiment: item.sentiment,
    emotion: item.emotion,
    confidence: item.confidence,
    breakdown: item.breakdown,
    explanation: item.explanation,
    model: item.model,
    activeModelUsed: item.active_model_used,
  };
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await fetch(`${API_BASE}/api/health`);
  if (!res.ok) {
    throw new Error(`Health check failed (${res.status})`);
  }
  return res.json();
}

export async function analyzeSingleCommentApi(
  comment: string,
  model: ModelId,
  emotionEnabled = true
): Promise<CommentAnalysis> {
  const res = await fetch(`${API_BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      comment,
      model,
      emotion_enabled: emotionEnabled,
      source: 'Manual',
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Analysis failed (${res.status})`);
  }
  const data: ApiAnalyzeResponse = await res.json();
  return mapAnalyzeResponse(data);
}

export async function analyzeCsvFileApi(
  file: File,
  commentColumn: string,
  model: ModelId,
  emotionEnabled: boolean
) {
  const form = new FormData();
  form.append('file', file);
  form.append('comment_column', commentColumn);
  form.append('model', model);
  form.append('emotion_enabled', String(emotionEnabled));

  const res = await fetch(`${API_BASE}/api/analyze-csv`, {
    method: 'POST',
    body: form,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `CSV analysis failed (${res.status})`);
  }
  const data: ApiCsvAnalyzeResponse = await res.json();
  return {
    ...data,
    results: data.results.map(mapAnalyzeResponse),
  };
}

export async function loadProjectDatasetApi(
  limit = 100,
  model: ModelId = 'xlmr_large',
  emotionEnabled = true,
  datasetId: EvalDatasetId = 'combined'
) {
  const res = await fetch(`${API_BASE}/api/dataset/load-project`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      limit,
      model,
      emotion_enabled: emotionEnabled,
      dataset_id: datasetId,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Failed to load project dataset (${res.status})`);
  }
  const data: ApiCsvAnalyzeResponse = await res.json();
  return {
    ...data,
    results: data.results.map(mapAnalyzeResponse),
  };
}

interface ApiLatestDatasetResponse {
  available: boolean;
  dataset: ApiCsvAnalyzeResponse | null;
}

export function mapCsvResponseToDataset(
  data: ApiCsvAnalyzeResponse
): AnalyzedDataset {
  return {
    name: data.filename,
    model: data.model,
    activeModelUsed: data.active_model_used,
    detectedRows: data.detected_rows,
    validCount: data.valid_count,
    skippedCount: data.skipped_count,
    topPositiveTerms: data.top_positive_terms,
    topNegativeTerms: data.top_negative_terms,
    results: data.results.map(mapAnalyzeResponse),
  };
}

export async function fetchLatestDatasetApi(): Promise<AnalyzedDataset | null> {
  const res = await fetch(`${API_BASE}/api/dataset/latest`);
  if (!res.ok) {
    throw new Error(`Failed to fetch saved CSV results (${res.status})`);
  }
  const data: ApiLatestDatasetResponse = await res.json();
  if (!data.available || !data.dataset) {
    return null;
  }
  return mapCsvResponseToDataset(data.dataset);
}

export async function clearLatestDatasetApi(): Promise<void> {
  const res = await fetch(`${API_BASE}/api/dataset/latest`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(`Failed to clear saved CSV results (${res.status})`);
  }
}

export async function fetchModelComparisonApi(
  datasetId: EvalDatasetId = 'combined'
): Promise<ModelComparisonData> {
  const res = await fetch(
    `${API_BASE}/api/model-comparison?dataset_id=${encodeURIComponent(datasetId)}`
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch model comparison (${res.status})`);
  }
  return res.json();
}

export async function runModelComparisonApi(
  sampleSize: number,
  datasetId: EvalDatasetId = 'combined'
): Promise<ModelComparisonData> {
  const res = await fetch(`${API_BASE}/api/model-comparison/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sample_size: sampleSize, dataset_id: datasetId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `Model evaluation failed (${res.status})`);
  }
  return res.json();
}
