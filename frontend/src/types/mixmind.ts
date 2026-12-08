export type PageId =
  | 'dashboard'
  | 'analyze'
  | 'upload'
  | 'models'
  | 'reports';

export type SentimentLabel = 'Positive' | 'Negative' | 'Neutral';

export type ModelId = 'xlmr_large' | 'xlmr_sinhala' | 'svm' | 'nb';

export type EvalDatasetId = 'combined' | 'cleaned';

export type DashboardResultSource = 'csv' | 'regular';

export type ReportResultSource = 'csv' | 'regular' | 'both';

export interface ConfidenceBreakdown {
  Positive: number;
  Negative: number;
  Neutral: number;
}

export interface CommentAnalysis {
  id: string;
  comment: string;
  source: string;
  language: string;
  sentiment: SentimentLabel;
  emotion: string;
  confidence: number;
  breakdown: ConfidenceBreakdown;
  explanation: string;
  model: ModelId;
  activeModelUsed: string;
}

export interface TermFrequency {
  rank: number;
  term: string;
  count: number;
}

export interface ModelEvaluationMetric {
  id: ModelId;
  name: string;
  short_name: string;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  color: string;
  rationale: string;
}

export interface ModelComparisonData {
  dataset_id: EvalDatasetId;
  dataset_name: string;
  total_dataset_rows: number;
  split_description: string;
  evaluated_sample_size: number;
  classes_count: number;
  evaluated_at: string;
  models: ModelEvaluationMetric[];
}

export interface CsvRowPreview {
  row: number;
  comment: string;
  source: string;
  language: string;
  raw: Record<string, string>;
}

export interface UploadedCsvDraft {
  file: File;
  name: string;
  sizeLabel: string;
  detectedRows: number;
  validCount: number;
  skippedCount: number;
  columns: string[];
  selectedColumn: string;
  selectedModel: ModelId;
  emotionEnabled: boolean;
  allRows: Record<string, string>[];
}

export interface AnalyzedDataset {
  name: string;
  model: ModelId;
  activeModelUsed: string;
  detectedRows: number;
  validCount: number;
  skippedCount: number;
  topPositiveTerms: TermFrequency[];
  topNegativeTerms: TermFrequency[];
  results: CommentAnalysis[];
}
