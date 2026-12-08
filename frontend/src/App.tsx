import { useEffect, useState } from 'react';
import { Navbar } from './components/Navbar';
import { PageHeader } from './components/PageHeader';
import { AnalyzeCommentPage } from './pages/AnalyzeCommentPage';
import { DashboardPage } from './pages/DashboardPage';
import { ModelComparisonPage } from './pages/ModelComparisonPage';
import { ReportsPage } from './pages/ReportsPage';
import { UploadCsvPage } from './pages/UploadCsvPage';
import type {
  AnalyzedDataset,
  CommentAnalysis,
  DashboardResultSource,
  EvalDatasetId,
  ModelComparisonData,
  ModelId,
  PageId,
  ReportResultSource,
  UploadedCsvDraft,
} from './types/mixmind';
import { formatBytes, parseCsvText } from './utils/analyzer';
import {
  analyzeCsvFileApi,
  analyzeSingleCommentApi,
  clearLatestDatasetApi,
  fetchHealth,
  fetchLatestDatasetApi,
  fetchModelComparisonApi,
  loadProjectDatasetApi,
  runModelComparisonApi,
} from './utils/api';

const RECENT_STORAGE_KEY = 'mixmind_recent_analyses_v1';
const DATASET_STORAGE_KEY = 'mixmind_analyzed_dataset_v1';
const DASHBOARD_SOURCE_KEY = 'mixmind_dashboard_source_v1';
const REPORTS_SOURCE_KEY = 'mixmind_reports_source_v1';

const PAGE_META: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Dashboard',
    subtitle: 'An overview of your Sinhala–English comment insights.',
  },
  analyze: {
    title: 'Analyze comment',
    subtitle: 'Understand the sentiment and emotion behind a single comment.',
  },
  upload: {
    title: 'Upload CSV',
    subtitle: 'Turn a collection of social comments into meaningful insights.',
  },
  models: {
    title: 'Model comparison',
    subtitle: 'Evaluate candidate models on the same code-mixed dataset.',
  },
  reports: {
    title: 'Reports',
    subtitle: 'Explore, filter, and export your comment analysis results.',
  },
};

function loadStoredAnalyses(): CommentAnalysis[] {
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        (item.sentiment === 'Positive' ||
          item.sentiment === 'Negative' ||
          item.sentiment === 'Neutral')
    );
  } catch {
    return [];
  }
}

function loadStoredDataset(): AnalyzedDataset | null {
  try {
    const raw = window.localStorage.getItem(DATASET_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.results)) return null;
    return parsed as AnalyzedDataset;
  } catch {
    return null;
  }
}

function loadStoredDashboardSource(
  hasStoredDataset: boolean
): DashboardResultSource {
  try {
    const raw = window.localStorage.getItem(DASHBOARD_SOURCE_KEY);
    if (raw === 'csv' || raw === 'regular') return raw;
  } catch {
    /* ignore */
  }
  return hasStoredDataset ? 'csv' : 'regular';
}

function loadStoredReportsSource(hasStoredDataset: boolean): ReportResultSource {
  try {
    const raw = window.localStorage.getItem(REPORTS_SOURCE_KEY);
    if (raw === 'csv' || raw === 'regular' || raw === 'both') return raw;
  } catch {
    /* ignore */
  }
  return hasStoredDataset ? 'csv' : 'regular';
}

export function App() {
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');
  const [languageMode, setLanguageMode] = useState<'EN / SI' | 'EN' | 'SI'>('EN / SI');
  const [searchQuery, setSearchQuery] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [deviceLabel, setDeviceLabel] = useState<string>('cpu');

  // Single-comment analyzer state
  const [commentText, setCommentText] = useState('');
  const [analyzeModel, setAnalyzeModel] = useState<ModelId>('xlmr_large');
  const [analyzeEmotion, setAnalyzeEmotion] = useState<boolean>(true);
  const [currentResult, setCurrentResult] = useState<CommentAnalysis | null>(null);
  const [recentAnalyses, setRecentAnalyses] = useState<CommentAnalysis[]>(
    loadStoredAnalyses
  );
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // CSV Upload draft & analyzed dataset state
  const [csvDraft, setCsvDraft] = useState<UploadedCsvDraft | null>(null);
  const [analyzedDataset, setAnalyzedDataset] = useState<AnalyzedDataset | null>(
    loadStoredDataset
  );
  const [dashboardResultSource, setDashboardResultSource] =
    useState<DashboardResultSource>(() =>
      loadStoredDashboardSource(loadStoredDataset() !== null)
    );
  const [reportsResultSource, setReportsResultSource] =
    useState<ReportResultSource>(() =>
      loadStoredReportsSource(loadStoredDataset() !== null)
    );
  const [isBatchAnalyzing, setIsBatchAnalyzing] = useState(false);

  // Real model evaluation state
  const [evalDatasetId, setEvalDatasetId] = useState<EvalDatasetId>('combined');
  const [modelComparison, setModelComparison] =
    useState<ModelComparisonData | null>(null);
  const [isEvaluatingModels, setIsEvaluatingModels] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        setBackendOnline(h.status === 'ok');
        setDeviceLabel(h.device || 'cpu');
      })
      .catch(() => {
        setBackendOnline(false);
      });

    fetchModelComparisonApi('combined')
      .then((mc) => setModelComparison(mc))
      .catch(() => {
        /* Backend offline or unreachable */
      });

    fetchLatestDatasetApi()
      .then((latest) => {
        if (!latest) return;
        setAnalyzedDataset(latest);
        try {
          if (window.localStorage.getItem(DASHBOARD_SOURCE_KEY) === null) {
            setDashboardResultSource('csv');
          }
          if (window.localStorage.getItem(REPORTS_SOURCE_KEY) === null) {
            setReportsResultSource('csv');
          }
        } catch {
          /* ignore */
        }
      })
      .catch(() => {
        /* Backend offline or unreachable */
      });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        RECENT_STORAGE_KEY,
        JSON.stringify(recentAnalyses)
      );
    } catch {
      /* Ignore storage quota errors */
    }
  }, [recentAnalyses]);

  useEffect(() => {
    try {
      if (analyzedDataset) {
        window.localStorage.setItem(
          DATASET_STORAGE_KEY,
          JSON.stringify(analyzedDataset)
        );
      } else {
        window.localStorage.removeItem(DATASET_STORAGE_KEY);
      }
    } catch {
      /* Ignore storage quota errors (backend cache still persists large CSVs) */
    }
  }, [analyzedDataset]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DASHBOARD_SOURCE_KEY, dashboardResultSource);
    } catch {
      /* ignore */
    }
  }, [dashboardResultSource]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REPORTS_SOURCE_KEY, reportsResultSource);
    } catch {
      /* ignore */
    }
  }, [reportsResultSource]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const cycleLanguage = () => {
    setLanguageMode((prev) =>
      prev === 'EN / SI' ? 'EN' : prev === 'EN' ? 'SI' : 'EN / SI'
    );
  };

  const runSingleAnalysis = async (
    text: string,
    model: ModelId,
    emotionEnabled = analyzeEmotion
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    setIsAnalyzing(true);
    try {
      const result = await analyzeSingleCommentApi(
        trimmed,
        model,
        emotionEnabled
      );
      setBackendOnline(true);
      setCurrentResult(result);
      setRecentAnalyses((prev) => [
        result,
        ...prev.filter((item) => item.comment !== result.comment).slice(0, 19),
      ]);
    } catch (err) {
      setBackendOnline(false);
      const msg = err instanceof Error ? err.message : 'Backend unavailable';
      setToast(`Could not run inference: ${msg}. Make sure FastAPI is running on port 8000.`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleQuickAnalyze = (text: string) => {
    setCommentText(text);
    setCurrentPage('analyze');
    void runSingleAnalysis(text, analyzeModel, analyzeEmotion);
  };

  const handleSelectExample = (example: string) => {
    setCommentText(example);
    void runSingleAnalysis(example, analyzeModel, analyzeEmotion);
  };

  const handleFileSelected = async (file: File) => {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      setToast('Please upload a UTF-8 .csv file.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setToast('File exceeds the 10 MB upload limit.');
      return;
    }

    const text = await file.text();
    const { columns, rows, skipped } = parseCsvText(text);
    if (rows.length === 0) {
      setToast('The selected CSV contains no data rows.');
      return;
    }

    const defaultCol =
      columns.find((c) => /comment|sentence|text|review|body/i.test(c)) ??
      columns[0] ??
      'comment';

    const validCount = rows.filter(
      (r) => (r[defaultCol] ?? '').trim().length > 0
    ).length;

    setCsvDraft({
      file,
      name: file.name,
      sizeLabel: formatBytes(file.size),
      detectedRows: rows.length + skipped,
      validCount,
      skippedCount: skipped + (rows.length - validCount),
      columns,
      selectedColumn: defaultCol,
      selectedModel: csvDraft?.selectedModel ?? analyzeModel,
      emotionEnabled: csvDraft?.emotionEnabled ?? analyzeEmotion,
      allRows: rows,
    });

    setToast(`Loaded ${file.name} (${rows.length.toLocaleString()} rows).`);
  };

  const handleRunBatchAnalysis = async () => {
    if (!csvDraft) return;
    setIsBatchAnalyzing(true);
    try {
      const res = await analyzeCsvFileApi(
        csvDraft.file,
        csvDraft.selectedColumn,
        csvDraft.selectedModel,
        csvDraft.emotionEnabled
      );
      setBackendOnline(true);
      setAnalyzedDataset({
        name: res.filename,
        model: res.model,
        activeModelUsed: res.active_model_used,
        detectedRows: res.detected_rows,
        validCount: res.valid_count,
        skippedCount: res.skipped_count,
        topPositiveTerms: res.top_positive_terms,
        topNegativeTerms: res.top_negative_terms,
        results: res.results,
      });
      setDashboardResultSource('csv');
      setReportsResultSource('csv');
      setCurrentPage('reports');
      setToast(
        `Analyzed ${res.valid_count.toLocaleString()} comments with ${res.active_model_used}.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Batch analysis failed';
      setToast(msg);
    } finally {
      setIsBatchAnalyzing(false);
    }
  };

  const handleLoadProjectDataset = async () => {
    setIsBatchAnalyzing(true);
    try {
      const model = csvDraft?.selectedModel ?? analyzeModel;
      const emotionEnabled = csvDraft?.emotionEnabled ?? analyzeEmotion;
      const res = await loadProjectDatasetApi(100, model, emotionEnabled, evalDatasetId);
      setBackendOnline(true);
      setAnalyzedDataset({
        name: res.filename,
        model: res.model,
        activeModelUsed: res.active_model_used,
        detectedRows: res.detected_rows,
        validCount: res.valid_count,
        skippedCount: res.skipped_count,
        topPositiveTerms: res.top_positive_terms,
        topNegativeTerms: res.top_negative_terms,
        results: res.results,
      });
      setDashboardResultSource('csv');
      setReportsResultSource('csv');
      setCurrentPage('reports');
      setToast(
        `Loaded and analyzed ${res.valid_count} comments from ${res.filename} (${res.detected_rows.toLocaleString()} total rows).`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not load project dataset';
      setToast(msg);
    } finally {
      setIsBatchAnalyzing(false);
    }
  };

  const handleClearCsvDataset = () => {
    setAnalyzedDataset(null);
    setDashboardResultSource('regular');
    if (reportsResultSource === 'csv') {
      setReportsResultSource('regular');
    }
    void clearLatestDatasetApi().catch(() => {
      /* ignore if backend offline */
    });
    setToast('Cleared saved CSV prediction results.');
  };

  const handleChangeEvalDataset = async (datasetId: EvalDatasetId) => {
    setEvalDatasetId(datasetId);
    try {
      const mc = await fetchModelComparisonApi(datasetId);
      setModelComparison(mc);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load metrics';
      setToast(msg);
    }
  };

  const handleRunEvaluation = async (
    sampleSize: number,
    datasetId: EvalDatasetId
  ) => {
    setIsEvaluatingModels(true);
    try {
      const res = await runModelComparisonApi(sampleSize, datasetId);
      setBackendOnline(true);
      setModelComparison(res);
      setToast(
        `Evaluated XLM-R Large, XLM-R Sinhala, SVM, and Weighted NB on ${res.evaluated_sample_size} held-out rows.`
      );
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Model evaluation failed';
      setToast(msg);
    } finally {
      setIsEvaluatingModels(false);
    }
  };

  const meta = PAGE_META[currentPage];
  const headerBadge =
    analyzedDataset && recentAnalyses.length > 0
      ? `${analyzedDataset.name} · ${recentAnalyses.length} regular`
      : analyzedDataset
      ? analyzedDataset.name
      : recentAnalyses.length > 0
      ? `${recentAnalyses.length} regular`
      : 'No dataset';

  return (
    <div className="app-shell">
      <Navbar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        backendOnline={backendOnline}
        deviceLabel={deviceLabel}
        languageMode={languageMode}
        onCycleLanguage={cycleLanguage}
      />

      <main className="page-container">
        <PageHeader
          title={meta.title}
          subtitle={meta.subtitle}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onSearchSubmit={() => setCurrentPage('reports')}
          badgeLabel={headerBadge}
        />

        {currentPage === 'dashboard' && (
          <DashboardPage
            dataset={analyzedDataset}
            recentAnalyses={recentAnalyses}
            resultSource={dashboardResultSource}
            onChangeResultSource={setDashboardResultSource}
            onClearCsvDataset={handleClearCsvDataset}
            modelComparison={modelComparison}
            isLoadingDataset={isBatchAnalyzing}
            onNavigate={setCurrentPage}
            onQuickAnalyze={handleQuickAnalyze}
            onLoadProjectDataset={() => void handleLoadProjectDataset()}
          />
        )}

        {currentPage === 'analyze' && (
          <AnalyzeCommentPage
            commentText={commentText}
            onCommentTextChange={setCommentText}
            selectedModel={analyzeModel}
            onModelChange={(model) => {
              setAnalyzeModel(model);
              if (commentText.trim()) {
                void runSingleAnalysis(commentText, model, analyzeEmotion);
              }
            }}
            emotionEnabled={analyzeEmotion}
            onEmotionToggle={(enabled) => {
              setAnalyzeEmotion(enabled);
              if (commentText.trim()) {
                void runSingleAnalysis(commentText, analyzeModel, enabled);
              }
            }}
            currentResult={currentResult}
            recentAnalyses={recentAnalyses}
            isAnalyzing={isAnalyzing}
            onAnalyze={() =>
              void runSingleAnalysis(commentText, analyzeModel, analyzeEmotion)
            }
            onSelectExample={handleSelectExample}
            onSelectHistoryItem={(item) => {
              setCommentText(item.comment);
              setCurrentResult(item);
            }}
            onClearHistory={() => {
              setRecentAnalyses([]);
              setCurrentResult(null);
            }}
          />
        )}

        {currentPage === 'upload' && (
          <UploadCsvPage
            draft={csvDraft}
            analyzedDataset={analyzedDataset}
            defaultModel={analyzeModel}
            defaultEmotionEnabled={analyzeEmotion}
            isBatchAnalyzing={isBatchAnalyzing}
            onFileSelected={handleFileSelected}
            onUpdateDraft={(patch) =>
              setCsvDraft((prev) => (prev ? { ...prev, ...patch } : prev))
            }
            onRunBatchAnalysis={() => void handleRunBatchAnalysis()}
            onLoadProjectDataset={() => void handleLoadProjectDataset()}
            onNavigate={setCurrentPage}
            onClearCsvDataset={handleClearCsvDataset}
          />
        )}

        {currentPage === 'models' && (
          <ModelComparisonPage
            data={modelComparison}
            evalDatasetId={evalDatasetId}
            isEvaluating={isEvaluatingModels}
            onChangeDataset={(id) => void handleChangeEvalDataset(id)}
            onRunEvaluation={(size, id) => void handleRunEvaluation(size, id)}
          />
        )}

        {currentPage === 'reports' && (
          <ReportsPage
            dataset={analyzedDataset}
            recentAnalyses={recentAnalyses}
            resultSource={reportsResultSource}
            onChangeResultSource={setReportsResultSource}
            onClearCsvDataset={handleClearCsvDataset}
            globalSearchQuery={searchQuery}
            onShowToast={setToast}
          />
        )}
      </main>

      {toast && (
        <div className="toast-banner" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
