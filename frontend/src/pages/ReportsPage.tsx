import { useEffect, useMemo, useState } from 'react';
import { MODEL_SHORT_LABELS } from '../constants/models';
import { SentimentBadge } from '../components/SentimentBadge';
import { exportResultsToCsv, type ExportableAnalysis } from '../utils/analyzer';
import type {
  AnalyzedDataset,
  CommentAnalysis,
  ReportResultSource,
  SentimentLabel,
} from '../types/mixmind';

interface ReportsPageProps {
  dataset: AnalyzedDataset | null;
  recentAnalyses: CommentAnalysis[];
  resultSource: ReportResultSource;
  onChangeResultSource: (source: ReportResultSource) => void;
  onClearCsvDataset: () => void;
  globalSearchQuery: string;
  onShowToast: (msg: string) => void;
}

type ExportScope = 'current' | 'csv' | 'regular' | 'both';

const PAGE_SIZE = 7;

export function ReportsPage({
  dataset,
  recentAnalyses,
  resultSource,
  onChangeResultSource,
  onClearCsvDataset,
  globalSearchQuery,
  onShowToast,
}: ReportsPageProps) {
  const [localSearch, setLocalSearch] = useState(globalSearchQuery);
  const [sentimentFilter, setSentimentFilter] = useState<'ALL' | SentimentLabel>('ALL');
  const [sourceFilter, setSourceFilter] = useState<string>('ALL');
  const [exportScope, setExportScope] = useState<ExportScope>('current');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setLocalSearch(globalSearchQuery);
    setPage(1);
  }, [globalSearchQuery]);

  const csvRows = useMemo<ExportableAnalysis[]>(
    () =>
      (dataset?.results ?? []).map((row) => ({
        ...row,
        predictionType: 'CSV',
      })),
    [dataset]
  );

  const regularRows = useMemo<ExportableAnalysis[]>(
    () =>
      recentAnalyses.map((row) => ({
        ...row,
        predictionType: 'Regular',
      })),
    [recentAnalyses]
  );

  const activeResults = useMemo<ExportableAnalysis[]>(() => {
    if (resultSource === 'csv') return csvRows;
    if (resultSource === 'regular') return regularRows;
    return [...csvRows, ...regularRows];
  }, [resultSource, csvRows, regularRows]);

  const sources = useMemo(() => {
    return Array.from(
      new Set(activeResults.map((r) => r.source).filter(Boolean))
    );
  }, [activeResults]);

  const filtered = useMemo(() => {
    const q = localSearch.trim().toLowerCase();
    return activeResults.filter((row) => {
      if (sentimentFilter !== 'ALL' && row.sentiment !== sentimentFilter) {
        return false;
      }
      if (sourceFilter !== 'ALL' && row.source !== sourceFilter) {
        return false;
      }
      if (q) {
        return (
          row.comment.toLowerCase().includes(q) ||
          row.source.toLowerCase().includes(q) ||
          row.sentiment.toLowerCase().includes(q) ||
          row.emotion.toLowerCase().includes(q) ||
          row.id.toLowerCase().includes(q) ||
          (row.predictionType ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activeResults, localSearch, sentimentFilter, sourceFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const summaryStats = useMemo(() => {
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

  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endIdx = (safePage - 1) * PAGE_SIZE + pageRows.length;

  const rowsForExport = useMemo<ExportableAnalysis[]>(() => {
    if (exportScope === 'csv') return csvRows;
    if (exportScope === 'regular') return regularRows;
    if (exportScope === 'both') return [...csvRows, ...regularRows];
    return filtered;
  }, [exportScope, csvRows, regularRows, filtered]);

  const handleExport = () => {
    if (rowsForExport.length === 0) return;
    const csvBase = dataset ? dataset.name.replace(/\.csv$/i, '') : 'csv_predictions';
    let outName = 'mixmind_report.csv';

    if (exportScope === 'csv') {
      outName = `${csvBase}_csv_predictions.csv`;
    } else if (exportScope === 'regular') {
      outName = 'mixmind_regular_predictions.csv';
    } else if (exportScope === 'both') {
      outName = `${csvBase}_plus_regular_predictions.csv`;
    } else if (resultSource === 'csv') {
      outName = `${csvBase}_report.csv`;
    } else if (resultSource === 'regular') {
      outName = 'mixmind_regular_report.csv';
    } else {
      outName = `${csvBase}_combined_report.csv`;
    }

    exportResultsToCsv(
      rowsForExport,
      outName,
      resultSource === 'regular' ? 'Regular' : 'CSV'
    );
    onShowToast(
      `Exported ${rowsForExport.length.toLocaleString()} predictions to ${outName}.`
    );
  };

  const activeModelName =
    resultSource === 'csv' && dataset
      ? dataset.activeModelUsed
      : resultSource === 'both' && dataset
      ? `Multiple (${dataset.activeModelUsed} / session)`
      : activeResults[0]?.activeModelUsed ?? MODEL_SHORT_LABELS.xlmr_large;

  return (
    <div>
      {/* Row 1: 4 Summary Cards */}
      <div className="metric-grid-4">
        <div className="report-summary-card total">
          <div className="report-summary-head">
            <span className="report-summary-dot" />
            <span>Comments analyzed</span>
          </div>
          <div className="report-summary-bottom">
            <span className="report-summary-num">
              {summaryStats.total.toLocaleString()}
            </span>
            <span className="report-summary-pct">
              {summaryStats.total > 0 ? '100% of active view' : 'No comments yet'}
            </span>
          </div>
        </div>

        <div className="report-summary-card positive">
          <div className="report-summary-head">
            <span className="report-summary-dot" />
            <span>Positive</span>
          </div>
          <div className="report-summary-bottom">
            <span className="report-summary-num">
              {summaryStats.Positive.count.toLocaleString()}
            </span>
            <span className="report-summary-pct">
              {summaryStats.Positive.percent}% of comments
            </span>
          </div>
        </div>

        <div className="report-summary-card negative">
          <div className="report-summary-head">
            <span className="report-summary-dot" />
            <span>Negative</span>
          </div>
          <div className="report-summary-bottom">
            <span className="report-summary-num">
              {summaryStats.Negative.count.toLocaleString()}
            </span>
            <span className="report-summary-pct">
              {summaryStats.Negative.percent}% of comments
            </span>
          </div>
        </div>

        <div className="report-summary-card neutral">
          <div className="report-summary-head">
            <span className="report-summary-dot" />
            <span>Neutral</span>
          </div>
          <div className="report-summary-bottom">
            <span className="report-summary-num">
              {summaryStats.Neutral.count.toLocaleString()}
            </span>
            <span className="report-summary-pct">
              {summaryStats.Neutral.percent}% of comments
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Filters & Dual Export Bar */}
      <section className="card report-filters-bar">
        <div className="report-filters-left">
          <input
            type="search"
            className="report-search-input"
            placeholder="Search analyzed comments..."
            value={localSearch}
            onChange={(e) => {
              setLocalSearch(e.target.value);
              setPage(1);
            }}
            aria-label="Search analyzed comments"
          />

          <select
            className="filter-select"
            value={resultSource}
            onChange={(e) => {
              onChangeResultSource(e.target.value as ReportResultSource);
              setSourceFilter('ALL');
              setPage(1);
            }}
            aria-label="Prediction result set"
          >
            <option value="csv">
              CSV predictions ({csvRows.length.toLocaleString()})
            </option>
            <option value="regular">
              Regular predictions ({regularRows.length.toLocaleString()})
            </option>
            <option value="both">
              Both: CSV + Regular ({(csvRows.length + regularRows.length).toLocaleString()})
            </option>
          </select>

          <select
            className="filter-select"
            value={sentimentFilter}
            onChange={(e) => {
              setSentimentFilter(e.target.value as 'ALL' | SentimentLabel);
              setPage(1);
            }}
            aria-label="Filter by sentiment"
          >
            <option value="ALL">All sentiments</option>
            <option value="Positive">Positive</option>
            <option value="Negative">Negative</option>
            <option value="Neutral">Neutral</option>
          </select>

          <select
            className="filter-select"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by source"
          >
            <option value="ALL">All sources</option>
            {sources.map((src) => (
              <option key={src} value={src}>
                {src}
              </option>
            ))}
          </select>
        </div>

        <div className="report-export-controls">
          <select
            className="filter-select report-export-select"
            value={exportScope}
            onChange={(e) => setExportScope(e.target.value as ExportScope)}
            aria-label="Choose results to export"
          >
            <option value="current">
              Export current view ({filtered.length.toLocaleString()})
            </option>
            <option value="csv">
              Export CSV predictions ({csvRows.length.toLocaleString()})
            </option>
            <option value="regular">
              Export regular predictions ({regularRows.length.toLocaleString()})
            </option>
            <option value="both">
              Export both: CSV + Regular ({(csvRows.length + regularRows.length).toLocaleString()})
            </option>
          </select>

          <button
            type="button"
            className="btn-primary export-csv-btn"
            onClick={handleExport}
            disabled={rowsForExport.length === 0}
          >
            Export CSV
          </button>
        </div>
      </section>

      {/* Row 3: Analysis Results Table */}
      <section className="card report-table-card">
        <div className="table-card-header">
          <div>
            <h2 className="card-title-lg">Analysis results</h2>
            <p className="card-subtitle-md">
              {resultSource === 'csv'
                ? dataset
                  ? `CSV predictions · ${dataset.name} (${dataset.results.length.toLocaleString()} saved rows)`
                  : 'No CSV predictions saved yet. Upload or load a CSV dataset first.'
                : resultSource === 'regular'
                ? recentAnalyses.length > 0
                  ? `Regular comment predictions (${recentAnalyses.length.toLocaleString()} saved comments)`
                  : 'No regular comment predictions yet. Analyze a comment first.'
                : `Combined CSV (${csvRows.length.toLocaleString()}) & Regular (${regularRows.length.toLocaleString()}) predictions`}
            </p>
          </div>

          <div className="report-header-right">
            {dataset && (
              <button
                type="button"
                className="link-btn"
                onClick={onClearCsvDataset}
              >
                Clear CSV results
              </button>
            )}
            <span className="report-model-tag">Model: {activeModelName}</span>
          </div>
        </div>

        <table className="data-table soft-header report-table">
          <thead>
            <tr>
              <th style={{ width: '34%' }}>COMMENT</th>
              <th style={{ width: '9%' }}>TYPE</th>
              <th style={{ width: '11%' }}>SOURCE</th>
              <th style={{ width: '13%' }}>SENTIMENT</th>
              <th style={{ width: '13%' }}>EMOTION</th>
              <th style={{ width: '10%' }}>CONFIDENCE</th>
              <th style={{ width: '10%' }}>ID</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="table-muted-cell">
                  {activeResults.length === 0
                    ? resultSource === 'csv'
                      ? 'No CSV predictions available. Upload a CSV file or load the project dataset.'
                      : 'No analyzed comments yet. Analyze a comment or upload a CSV dataset first.'
                    : 'No comments match the current filters.'}
                </td>
              </tr>
            ) : (
              pageRows.map((row, idx) => (
                <tr
                  key={`${row.predictionType ?? 'row'}-${row.id}-${idx}`}
                  className={idx % 2 === 1 ? 'alt-row' : ''}
                >
                  <td className="table-comment-cell" style={{ fontSize: 12 }}>
                    {row.comment}
                  </td>
                  <td>
                    <span
                      className={`origin-pill ${
                        row.predictionType === 'CSV' ? 'csv' : 'regular'
                      }`}
                    >
                      {row.predictionType ?? 'Session'}
                    </span>
                  </td>
                  <td className="table-muted-cell" style={{ fontSize: 11 }}>
                    {row.source}
                  </td>
                  <td>
                    <SentimentBadge sentiment={row.sentiment} showDot />
                  </td>
                  <td className="table-muted-cell" style={{ fontSize: 11 }}>
                    {row.emotion === 'Not detected' ? '—' : row.emotion}
                  </td>
                  <td className="table-bold-cell">
                    {row.confidence.toFixed(1)}%
                  </td>
                  <td className="table-muted-cell" style={{ fontSize: 11 }}>
                    {row.id}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <div className="pagination-footer">
          <span className="pagination-info">
            Showing {startIdx}–{endIdx} of {filtered.length.toLocaleString()}{' '}
            comments
          </span>

          <div className="pagination-controls">
            <button
              type="button"
              className="page-btn"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>

            {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
              const p = i + 1;
              return (
                <button
                  key={p}
                  type="button"
                  className={`page-num-btn ${safePage === p ? 'active' : ''}`}
                  onClick={() => setPage(p)}
                >
                  {p}
                </button>
              );
            })}

            <button
              type="button"
              className="page-btn"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
