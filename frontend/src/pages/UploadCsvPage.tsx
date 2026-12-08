import { useMemo, useRef, useState } from 'react';
import { CSV_TEMPLATE_CONTENT, MODEL_LABELS } from '../constants/models';
import { detectCommentLanguage } from '../utils/analyzer';
import type {
  AnalyzedDataset,
  ModelId,
  PageId,
  UploadedCsvDraft,
} from '../types/mixmind';

interface UploadCsvPageProps {
  draft: UploadedCsvDraft | null;
  analyzedDataset: AnalyzedDataset | null;
  defaultModel: ModelId;
  defaultEmotionEnabled: boolean;
  isBatchAnalyzing: boolean;
  onFileSelected: (file: File) => void;
  onUpdateDraft: (
    patch: Partial<
      Pick<UploadedCsvDraft, 'selectedColumn' | 'selectedModel' | 'emotionEnabled'>
    >
  ) => void;
  onRunBatchAnalysis: () => void;
  onLoadProjectDataset: () => void;
  onNavigate: (page: PageId) => void;
  onClearCsvDataset: () => void;
}

export function UploadCsvPage({
  draft,
  analyzedDataset,
  defaultModel,
  defaultEmotionEnabled,
  isBatchAnalyzing,
  onFileSelected,
  onUpdateDraft,
  onRunBatchAnalysis,
  onLoadProjectDataset,
  onNavigate,
  onClearCsvDataset,
}: UploadCsvPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    onFileSelected(file);
  };

  const handleDownloadTemplate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const blob = new Blob([CSV_TEMPLATE_CONTENT], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mixmind_template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewRows = useMemo(() => {
    if (!draft) return [];
    const col = draft.selectedColumn;
    return draft.allRows.slice(0, 6).map((raw, idx) => {
      const commentVal = (raw[col] ?? '').trim();
      return {
        row: idx + 1,
        comment: commentVal || '(empty)',
        source: raw.source || raw.platform || 'CSV',
        language: raw.language || detectCommentLanguage(commentVal),
      };
    });
  }, [draft]);

  const validForSelectedColumn = useMemo(() => {
    if (!draft) return 0;
    const col = draft.selectedColumn;
    return draft.allRows.filter((r) => (r[col] ?? '').trim().length > 0).length;
  }, [draft]);

  const skippedForSelectedColumn = draft
    ? draft.detectedRows - validForSelectedColumn
    : 0;

  return (
    <div>
      {analyzedDataset && (
        <section className="card saved-csv-banner">
          <div>
            <p className="eval-dataset-label">Saved CSV prediction results</p>
            <p className="eval-dataset-value">
              {analyzedDataset.name} ·{' '}
              {analyzedDataset.results.length.toLocaleString()} comments analyzed with{' '}
              {analyzedDataset.activeModelUsed}
            </p>
          </div>
          <div className="dashboard-source-controls">
            <button
              type="button"
              className="btn-outline-dark saved-csv-action-btn"
              onClick={() => onNavigate('dashboard')}
            >
              View on Dashboard
            </button>
            <button
              type="button"
              className="btn-primary saved-csv-action-btn"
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
          </div>
        </section>
      )}

      <div className="upload-top-grid">
        {/* Left: Dataset Upload Card */}
        <section className="card upload-card">
          <div className="table-card-header">
            <div>
              <h2 className="card-title-lg">Upload your comments</h2>
              <p className="card-subtitle-md">
                Import a CSV file to analyze comments with our trained backend
                models.
              </p>
            </div>
            <button
              type="button"
              className="link-btn"
              onClick={onLoadProjectDataset}
              disabled={isBatchAnalyzing}
            >
              Load project dataset
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
          />

          <div
            className={`dropzone ${isDragging ? 'dragging' : ''}`}
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
          >
            <p className="dropzone-title">
              Drop your CSV file here, or browse files
            </p>
            <p className="dropzone-hint">
              UTF-8 encoded · .csv only · Maximum 10 MB
            </p>
            <button
              type="button"
              className="link-btn"
              onClick={handleDownloadTemplate}
            >
              Download CSV template
            </button>
          </div>

          {draft ? (
            <div className="uploaded-file-bar">
              <div className="uploaded-file-left">
                <div className="csv-icon-badge">CSV</div>
                <div>
                  <p className="uploaded-file-name">{draft.name}</p>
                  <p className="uploaded-file-meta">
                    {draft.sizeLabel} · {draft.detectedRows.toLocaleString()}{' '}
                    rows detected
                  </p>
                </div>
              </div>

              <button
                type="button"
                className="link-btn"
                onClick={() => fileInputRef.current?.click()}
              >
                Replace file
              </button>
            </div>
          ) : (
            <div className="uploaded-file-bar empty">
              <span className="table-muted-cell">
                No CSV file selected yet. Drop a file above or click &ldquo;Load
                project dataset&rdquo; to analyze combined_cleaned_sentiment_dataset.csv.
              </span>
            </div>
          )}
        </section>

        {/* Right: Import Settings Card */}
        <section className="card settings-card">
          <h2 className="card-title-lg">Import settings</h2>

          <div className="setting-field">
            <label htmlFor="comment-col-select" className="setting-label">
              Comment column
            </label>
            <select
              id="comment-col-select"
              className="select-box"
              disabled={!draft}
              value={draft?.selectedColumn ?? ''}
              onChange={(e) =>
                onUpdateDraft({ selectedColumn: e.target.value })
              }
            >
              {draft ? (
                draft.columns.map((col) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))
              ) : (
                <option value="">Upload a CSV to select column</option>
              )}
            </select>
          </div>

          <div className="setting-field">
            <label htmlFor="batch-model-select" className="setting-label">
              Analysis model
            </label>
            <select
              id="batch-model-select"
              className="select-box"
              disabled={!draft}
              value={draft?.selectedModel ?? defaultModel}
              onChange={(e) =>
                onUpdateDraft({ selectedModel: e.target.value as ModelId })
              }
            >
              <option value="xlmr_large">{MODEL_LABELS.xlmr_large}</option>
              <option value="xlmr_sinhala">{MODEL_LABELS.xlmr_sinhala}</option>
              <option value="svm">{MODEL_LABELS.svm}</option>
              <option value="nb">{MODEL_LABELS.nb}</option>
            </select>
          </div>

          <div className="section-divider" style={{ margin: '22px 0 20px' }} />

          <div className="toggle-row">
            <span className="setting-label" style={{ marginBottom: 0 }}>
              Emotion detection
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={draft?.emotionEnabled ?? defaultEmotionEnabled}
              disabled={!draft}
              className={`toggle-switch ${(draft?.emotionEnabled ?? defaultEmotionEnabled) ? 'on' : ''
                }`}
              onClick={() =>
                onUpdateDraft({
                  emotionEnabled: !(
                    draft?.emotionEnabled ?? defaultEmotionEnabled
                  ),
                })
              }
            >
              <span className="toggle-thumb" />
            </button>
          </div>
          <p className="toggle-desc">
            Include happiness, anger, sadness, and fear.
          </p>
          <p className="toggle-meta">Optional extension · Beta</p>
        </section>
      </div>

      {/* Bottom: Preview your dataset */}
      <section className="card preview-card">
        <div className="table-card-header">
          <div>
            <h2 className="card-title-lg">Preview your dataset</h2>
            <p className="card-subtitle-md">
              Verify the selected comment column before running batch inference.
            </p>
          </div>

          {draft && (
            <div className="preview-badges">
              <span className="status-pill valid">
                {validForSelectedColumn.toLocaleString()} valid comments
              </span>
              <span className="status-pill skipped">
                {skippedForSelectedColumn} empty rows skipped
              </span>
            </div>
          )}
        </div>

        {draft ? (
          <>
            <table className="data-table">
              <thead>
                <tr>
                  <th style={{ width: '74px' }}>ROW</th>
                  <th>COMMENT</th>
                  <th style={{ width: '165px' }}>SOURCE</th>
                  <th style={{ width: '160px' }}>LANGUAGE</th>
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row) => (
                  <tr key={row.row}>
                    <td className="table-muted-cell">{row.row}</td>
                    <td className="table-comment-cell" style={{ fontSize: 12 }}>
                      {row.comment}
                    </td>
                    <td>{row.source}</td>
                    <td>{row.language}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <p className="preview-count-note">
              Showing {previewRows.length} of{' '}
              {validForSelectedColumn.toLocaleString()} valid comments
            </p>

            <div className="section-divider" style={{ margin: '14px 0 18px' }} />

            <div className="preview-footer">
              <div>
                <p className="preview-ready-title">Ready for analysis</p>
                <p className="preview-ready-sub">
                  Reports classify comments as Positive, Negative, or Neutral.
                </p>
              </div>

              <button
                type="button"
                className="btn-primary analyze-dataset-btn"
                onClick={onRunBatchAnalysis}
                disabled={isBatchAnalyzing || validForSelectedColumn === 0}
              >
                {isBatchAnalyzing
                  ? 'Analyzing dataset...'
                  : `Analyze ${validForSelectedColumn.toLocaleString()} comments`}
              </button>
            </div>
          </>
        ) : (
          <div className="empty-table-state">
            Upload a CSV file above or load the project dataset to preview rows
            and run batch sentiment analysis.
          </div>
        )}
      </section>
    </div>
  );
}
