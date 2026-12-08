import { useMemo, useState } from 'react';
import { extractTopTermsClient } from '../utils/analyzer';
import type {
  AnalyzedDataset,
  CommentAnalysis,
  DashboardResultSource,
  ModelComparisonData,
  PageId,
  SentimentLabel,
} from '../types/mixmind';

interface DashboardPageProps {
  dataset: AnalyzedDataset | null;
  recentAnalyses: CommentAnalysis[];
  resultSource: DashboardResultSource;
  onChangeResultSource: (source: DashboardResultSource) => void;
  onClearCsvDataset: () => void;
  modelComparison: ModelComparisonData | null;
  isLoadingDataset: boolean;
  onNavigate: (page: PageId) => void;
  onQuickAnalyze: (comment: string) => void;
  onLoadProjectDataset: () => void;
}

const SENTIMENT_META: { label: SentimentLabel; color: string }[] = [
  { label: 'Positive', color: '#63c18c' },
  { label: 'Negative', color: '#e57d7d' },
  { label: 'Neutral', color: '#d4a65a' },
];

export function DashboardPage({
  dataset,
  recentAnalyses,
  resultSource,
  onChangeResultSource,
  onClearCsvDataset,
  modelComparison,
  isLoadingDataset,
  onNavigate,
  onQuickAnalyze,
  onLoadProjectDataset,
}: DashboardPageProps) {
  const [quickText, setQuickText] = useState('');
  const [hoveredSentiment, setHoveredSentiment] =
    useState<SentimentLabel | null>(null);

  const isCsvMode = resultSource === 'csv';
  const activeResults = isCsvMode ? (dataset?.results ?? []) : recentAnalyses;

  const stats = useMemo(() => {
    const total = activeResults.length;
    const divisor = total > 0 ? total : 1;
    const countOf = (label: SentimentLabel) =>
      activeResults.filter((r) => r.sentiment === label).length;

    const pos = countOf('Positive');
    const neg = countOf('Negative');
    const neu = countOf('Neutral');

    return {
      total,
      Positive: { count: pos, percent: total ? Number(((pos / divisor) * 100).toFixed(1)) : 0 },
      Negative: { count: neg, percent: total ? Number(((neg / divisor) * 100).toFixed(1)) : 0 },
      Neutral: { count: neu, percent: total ? Number(((neu / divisor) * 100).toFixed(1)) : 0 },
    };
  }, [activeResults]);

  const topPositiveTerms = useMemo(() => {
    if (isCsvMode) return dataset ? dataset.topPositiveTerms : [];
    return extractTopTermsClient(activeResults, 'Positive', 5);
  }, [isCsvMode, dataset, activeResults]);

  const topNegativeTerms = useMemo(() => {
    if (isCsvMode) return dataset ? dataset.topNegativeTerms : [];
    return extractTopTermsClient(activeResults, 'Negative', 5);
  }, [isCsvMode, dataset, activeResults]);

  // Dynamic SVG Donut Geometry
  const radius = 67;
  const strokeWidth = 24;
  const circumference = 2 * Math.PI * radius;

  const donutSegments = useMemo(() => {
    if (stats.total === 0) return [];
    let offset = 0;
    return SENTIMENT_META.map((item) => {
      const fraction = stats[item.label].count / stats.total;
      const length = fraction * circumference;
      const seg = {
        ...item,
        length,
        dashOffset: -offset,
      };
      offset += length;
      return seg;
    }).filter((s) => s.length > 0);
  }, [stats, circumference]);

  const chartMin = 50;
  const chartMax = 95;
  const xCoords = [45, 220, 395, 570];
  const metricKeys: ('accuracy' | 'precision' | 'recall' | 'f1')[] = [
    'accuracy',
    'precision',
    'recall',
    'f1',
  ];

  const yForScore = (val: number) => {
    const clamped = Math.max(chartMin, Math.min(chartMax, val));
    const ratio = (clamped - chartMin) / (chartMax - chartMin);
    return 170 - ratio * 150;
  };

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    onQuickAnalyze(quickText.trim());
  };

  return (
    <div>
      {/* Prediction Source Selector Bar */}
      <section className="card dashboard-source-bar">
        <div>
          <p className="eval-dataset-label">Active dashboard predictions</p>
          <p className="eval-dataset-value">
            {isCsvMode
              ? dataset
                ? `CSV predictions · ${dataset.name} (${dataset.results.length.toLocaleString()} comments · ${dataset.activeModelUsed})`
                : 'No CSV prediction results saved yet'
              : `Regular comment predictions (${recentAnalyses.length.toLocaleString()} saved)`}
          </p>
        </div>

        <div className="dashboard-source-controls">
          <label htmlFor="dashboard-source-select" className="eval-meta-classes">
            View results:
          </label>
          <select
            id="dashboard-source-select"
            className="filter-select dashboard-source-select"
            value={resultSource}
            onChange={(e) =>
              onChangeResultSource(e.target.value as DashboardResultSource)
            }
          >
            <option value="csv">
              CSV prediction results ({dataset ? dataset.results.length.toLocaleString() : 0})
            </option>
            <option value="regular">
              Regular comment results ({recentAnalyses.length.toLocaleString()})
            </option>
          </select>

          {isCsvMode && dataset && (
            <>
              <button
                type="button"
                className="link-btn"
                onClick={() => onNavigate('reports')}
              >
                Open in Reports
              </button>
              <button
                type="button"
                className="link-btn"
                onClick={onClearCsvDataset}
              >
                Clear CSV
              </button>
            </>
          )}

          {isCsvMode && !dataset && (
            <button
              type="button"
              className="link-btn"
              onClick={() => onNavigate('upload')}
            >
              Upload CSV
            </button>
          )}
        </div>
      </section>

      {/* Row 1: 4 Metric Cards (Positive, Negative, Neutral, Total) */}
      <div className="metric-grid-4">
        <div className="metric-card positive">
          <span className="metric-bar" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-label">Positive</span>
            <span className="metric-value">{stats.Positive.percent}%</span>
            <span className="metric-sub">
              {stats.Positive.count.toLocaleString()} comments
            </span>
          </div>
        </div>

        <div className="metric-card negative">
          <span className="metric-bar" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-label">Negative</span>
            <span className="metric-value">{stats.Negative.percent}%</span>
            <span className="metric-sub">
              {stats.Negative.count.toLocaleString()} comments
            </span>
          </div>
        </div>

        <div className="metric-card neutral">
          <span className="metric-bar" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-label">Neutral</span>
            <span className="metric-value">{stats.Neutral.percent}%</span>
            <span className="metric-sub">
              {stats.Neutral.count.toLocaleString()} comments
            </span>
          </div>
        </div>

        <div className="metric-card total">
          <span className="metric-bar" aria-hidden="true" />
          <div className="metric-content">
            <span className="metric-label">Total comments</span>
            <span className="metric-value">{stats.total.toLocaleString()}</span>
            <span className="metric-sub">
              {isCsvMode
                ? dataset
                  ? dataset.name
                  : 'No CSV analyzed yet'
                : 'Regular comment predictions'}
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Sentiment distribution + Top positive terms + Top negative terms */}
      <div className="dashboard-middle-row">
        <section className="card donut-card">
          <h2 className="card-title">Sentiment distribution</h2>
          <p className="card-subtitle">
            {isCsvMode
              ? dataset
                ? `CSV results from ${dataset.name}`
                : 'Upload or load a CSV dataset to view CSV predictions'
              : stats.total > 0
              ? 'From your regular comment analyses'
              : 'Analyze a comment to see regular results'}
          </p>

          <div className="donut-body">
            <div className="donut-chart-wrap" aria-label="Sentiment distribution chart">
              <svg width="164" height="164" viewBox="0 0 164 164">
                <circle
                  cx="82"
                  cy="82"
                  r={radius}
                  fill="none"
                  stroke="#ecdfd0"
                  strokeWidth={strokeWidth}
                />
                <g transform="rotate(-90 82 82)">
                  {donutSegments.map((seg) => (
                    <circle
                      key={seg.label}
                      cx="82"
                      cy="82"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={strokeWidth}
                      strokeDasharray={`${seg.length} ${circumference}`}
                      strokeDashoffset={seg.dashOffset}
                      style={{
                        opacity:
                          hoveredSentiment && hoveredSentiment !== seg.label
                            ? 0.35
                            : 1,
                        transition: 'opacity 0.18s ease',
                      }}
                    />
                  ))}
                </g>
              </svg>
              <div className="donut-center">
                <span className="donut-center-value">
                  {stats.total.toLocaleString()}
                </span>
                <span className="donut-center-label">comments</span>
              </div>
            </div>

            <div className="donut-legend">
              {SENTIMENT_META.map((item) => (
                <div
                  key={item.label}
                  className="donut-legend-row"
                  onMouseEnter={() => setHoveredSentiment(item.label)}
                  onMouseLeave={() => setHoveredSentiment(null)}
                >
                  <span className="donut-legend-left">
                    <span
                      className="legend-dot"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="donut-legend-pct">
                    {stats[item.label].percent}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <p className="donut-footnote">
            3 sentiment classes: Positive, Negative, and Neutral.
          </p>
        </section>

        <section className="card terms-card">
          <h2 className="card-title">Top positive terms</h2>
          <p className="card-subtitle">Most frequent in analyzed comments</p>

          {topPositiveTerms.length === 0 ? (
            <div className="empty-mini-state">
              No positive terms extracted yet.
            </div>
          ) : (
            <div className="terms-list">
              {topPositiveTerms.map((item) => (
                <div key={item.term} className="term-row">
                  <span className="term-rank positive">{item.rank}</span>
                  <span className="term-name">{item.term}</span>
                  <span className="term-count">{item.count}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card terms-card">
          <h2 className="card-title">Top negative terms</h2>
          <p className="card-subtitle">Most frequent in analyzed comments</p>

          {topNegativeTerms.length === 0 ? (
            <div className="empty-mini-state">
              No negative terms extracted yet.
            </div>
          ) : (
            <div className="terms-list">
              {topNegativeTerms.map((item) => (
                <div key={item.term} className="term-row">
                  <span className="term-rank negative">{item.rank}</span>
                  <span className="term-name">{item.term}</span>
                  <span className="term-count">{item.count}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 3: Model performance comparison + Quick analysis */}
      <div className="dashboard-bottom-row">
        <section className="card perf-overview-card">
          <div className="perf-overview-header">
            <div>
              <h2 className="card-title">Model performance comparison</h2>
              <p className="card-subtitle">
                {modelComparison
                  ? `Measured on ${modelComparison.dataset_name} (${modelComparison.evaluated_sample_size} held-out rows)`
                  : 'Loading evaluation scores from backend...'}
              </p>
            </div>

            <div className="chart-legend-inline" style={{ gap: 18, flexWrap: 'wrap' }}>
              {(modelComparison?.models ?? []).map((m) => (
                <span key={m.id} className="chart-legend-item">
                  <span
                    className="legend-dot"
                    style={{ backgroundColor: m.color }}
                  />
                  {m.short_name}
                </span>
              ))}
            </div>
          </div>

          <div className="line-chart-container">
            {[95, 80, 65, 50].map((tick) => (
              <div
                key={tick}
                className="line-chart-y-row"
                style={{ top: `${yForScore(tick) - 5}px` }}
              >
                <span className="line-chart-y-label">{tick}%</span>
                <span className="line-chart-gridline" />
              </div>
            ))}

            <div className="line-chart-svg-layer">
              {modelComparison && (
                <svg
                  viewBox="0 0 607 180"
                  width="100%"
                  height="180"
                  preserveAspectRatio="none"
                >
                  {modelComparison.models.map((m) => {
                    const pts = metricKeys
                      .map((k, idx) => `${xCoords[idx]},${yForScore(m[k])}`)
                      .join(' ');
                    return (
                      <g key={m.id}>
                        <polyline
                          fill="none"
                          stroke={m.color}
                          strokeWidth="2.5"
                          points={pts}
                        />
                        {metricKeys.map((k, idx) => (
                          <circle
                            key={k}
                            cx={xCoords[idx]}
                            cy={yForScore(m[k])}
                            r="4"
                            fill={m.color}
                          >
                            <title>{`${m.name} · ${k}: ${m[k]}%`}</title>
                          </circle>
                        ))}
                      </g>
                    );
                  })}
                </svg>
              )}
            </div>

            <div className="line-chart-x-labels">
              <span>Accuracy</span>
              <span>Precision</span>
              <span>Recall</span>
              <span>F1 score</span>
            </div>
          </div>

          <button
            type="button"
            className="link-btn perf-footer-link"
            onClick={() => onNavigate('models')}
          >
            View full comparison
          </button>
        </section>

        <section className="quick-analysis-card">
          <h2 className="quick-analysis-title">Quick analysis</h2>
          <p className="quick-analysis-sub">
            Run live inference with XLM-R Large or load a dataset.
          </p>

          <form onSubmit={handleQuickSubmit}>
            <textarea
              className="quick-textarea"
              placeholder="Type a Sinhala–English comment..."
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              maxLength={500}
            />
            <button
              type="submit"
              className="btn-primary quick-analyze-btn"
              disabled={!quickText.trim()}
            >
              Analyze comment
            </button>
          </form>

          <p className="quick-or-label">or analyze a dataset</p>

          <div className="quick-actions-row">
            <button
              type="button"
              className="btn-outline-dark quick-csv-btn"
              onClick={() => onNavigate('upload')}
            >
              Upload CSV file
            </button>
            <button
              type="button"
              className="btn-outline-dark quick-csv-btn"
              onClick={onLoadProjectDataset}
              disabled={isLoadingDataset}
            >
              {isLoadingDataset ? 'Analyzing...' : 'Load project dataset'}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
