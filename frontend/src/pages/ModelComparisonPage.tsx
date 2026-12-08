import { useEffect, useState } from 'react';
import type {
  EvalDatasetId,
  ModelComparisonData,
  ModelId,
} from '../types/mixmind';

interface ModelComparisonPageProps {
  data: ModelComparisonData | null;
  evalDatasetId: EvalDatasetId;
  isEvaluating: boolean;
  onChangeDataset: (datasetId: EvalDatasetId) => void;
  onRunEvaluation: (sampleSize: number, datasetId: EvalDatasetId) => void;
}

const METRIC_KEYS: {
  key: 'accuracy' | 'precision' | 'recall' | 'f1';
  label: string;
}[] = [
  { key: 'accuracy', label: 'Accuracy' },
  { key: 'precision', label: 'Precision' },
  { key: 'recall', label: 'Recall' },
  { key: 'f1', label: 'F1 score' },
];

export function ModelComparisonPage({
  data,
  evalDatasetId,
  isEvaluating,
  onChangeDataset,
  onRunEvaluation,
}: ModelComparisonPageProps) {
  const [selectedModelId, setSelectedModelId] = useState<ModelId>('xlmr_large');
  const [sampleSize, setSampleSize] = useState<number>(100);

  useEffect(() => {
    if (data?.models.length && !data.models.some((m) => m.id === selectedModelId)) {
      setSelectedModelId(data.models[0].id);
    }
  }, [data, selectedModelId]);

  const models = data?.models ?? [];
  const selectedModel =
    models.find((m) => m.id === selectedModelId) ?? models[0] ?? null;
  const topModelId = models[0]?.id;

  const chartHeight = 188;

  return (
    <div>
      {/* Top Evaluation Controls Bar */}
      <section className="card eval-controls-bar">
        <div>
          <label htmlFor="eval-dataset-select" className="eval-dataset-label">
            Evaluation dataset
          </label>
          <div style={{ marginTop: 4 }}>
            <select
              id="eval-dataset-select"
              className="filter-select"
              style={{ minWidth: 250, height: 34 }}
              value={evalDatasetId}
              onChange={(e) => onChangeDataset(e.target.value as EvalDatasetId)}
              disabled={isEvaluating}
            >
              <option value="combined">
                combined_cleaned_sentiment_dataset.csv (21,342 rows)
              </option>
              <option value="cleaned">
                cleaned_sentiment_dataset.csv (13,510 rows)
              </option>
            </select>
          </div>
        </div>

        <span className="eval-meta-text">
          {data ? data.split_description : 'Stratified 80/20 held-out test split'}
        </span>

        <div className="eval-sample-control">
          <label htmlFor="eval-sample-select" className="eval-meta-classes">
            Test sample:
          </label>
          <select
            id="eval-sample-select"
            className="filter-select"
            style={{ minWidth: 115, height: 34 }}
            value={sampleSize}
            onChange={(e) => setSampleSize(Number(e.target.value))}
            disabled={isEvaluating}
          >
            <option value={100}>100 rows</option>
            <option value={200}>200 rows</option>
            <option value={400}>400 rows</option>
          </select>
        </div>

        <button
          type="button"
          className="btn-primary compare-btn"
          onClick={() => onRunEvaluation(sampleSize, evalDatasetId)}
          disabled={isEvaluating}
        >
          {isEvaluating ? 'Evaluating...' : 'Compare models'}
        </button>
      </section>

      {/* Grouped Bar Chart Card */}
      <section className="card grouped-chart-card">
        <div className="grouped-chart-header">
          <div>
            <h2 className="card-title-lg">Performance across key metrics</h2>
            <p className="card-subtitle-md">
              Measured on the same held-out stratified test sample (
              {data ? `${data.classes_count} sentiment classes` : 'held-out split'}
              ).
            </p>
          </div>

          <div className="grouped-legend" style={{ gap: 24, flexWrap: 'wrap' }}>
            {models.map((m) => (
              <span key={m.id} className="chart-legend-item">
                <span
                  className="legend-square"
                  style={{ backgroundColor: m.color }}
                />
                {m.name}
              </span>
            ))}
          </div>
        </div>

        {models.length > 0 ? (
          <div className="bar-chart-area">
            {[
              { label: '100%', top: 0 },
              { label: '75%', top: 47 },
              { label: '50%', top: 94 },
              { label: '25%', top: 141 },
              { label: '0%', top: 188 },
            ].map((g) => (
              <div
                key={g.label}
                className="bar-grid-row"
                style={{ top: `${g.top}px` }}
              >
                <span className="bar-grid-label">{g.label}</span>
                <span className="bar-grid-line" />
              </div>
            ))}

            <div className="bar-groups-row">
              {METRIC_KEYS.map((metric) => (
                <div key={metric.key} className="bar-group">
                  <div className="bars-cluster" style={{ gap: 8 }}>
                    {models.map((model) => {
                      const val = model[metric.key];
                      const barHeight = Math.round((val / 100) * chartHeight);
                      return (
                        <div
                          key={model.id}
                          className="bar-column"
                          onClick={() => setSelectedModelId(model.id)}
                          title={`${model.name} · ${metric.label}: ${val}%`}
                        >
                          <span className="bar-value-label">{val.toFixed(1)}</span>
                          <div
                            className="bar-rect"
                            style={{
                              width: 24,
                              height: `${barHeight}px`,
                              backgroundColor: model.color,
                              outline:
                                selectedModelId === model.id
                                  ? '2px solid #8ec5ff'
                                  : 'none',
                              outlineOffset: 1,
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <span className="bar-group-title">{metric.label}</span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="empty-table-state">
            Connect to the backend API and click &ldquo;Compare models&rdquo; to
            evaluate all saved models.
          </div>
        )}
      </section>

      {/* Bottom Row: Comparison Table + Leading Candidate Dark Card */}
      <div className="model-bottom-grid">
        <section className="card model-table-card">
          <h2 className="card-title-lg">Model comparison</h2>
          <p className="card-subtitle">
            Weighted evaluation metrics from saved models in models/
          </p>

          <table className="data-table soft-header" style={{ marginTop: 18 }}>
            <thead>
              <tr>
                <th style={{ width: '36%' }}>MODEL</th>
                <th style={{ width: '16%' }}>ACCURACY</th>
                <th style={{ width: '16%' }}>PRECISION</th>
                <th style={{ width: '16%' }}>RECALL</th>
                <th style={{ width: '16%' }}>F1 SCORE</th>
              </tr>
            </thead>
            <tbody>
              {models.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-muted-cell">
                    No evaluation results loaded yet.
                  </td>
                </tr>
              ) : (
                models.map((model) => (
                  <tr
                    key={model.id}
                    className={`model-row ${
                      selectedModelId === model.id ? 'selected' : ''
                    }`}
                    onClick={() => setSelectedModelId(model.id)}
                  >
                    <td>{model.name}</td>
                    <td>{model.accuracy.toFixed(1)}%</td>
                    <td>{model.precision.toFixed(1)}%</td>
                    <td>{model.recall.toFixed(1)}%</td>
                    <td>{model.f1.toFixed(1)}%</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          <p
            className="table-footer-note"
            style={{ marginTop: 'auto', paddingTop: 16 }}
          >
            {data
              ? `Evaluated at ${new Date(data.evaluated_at).toLocaleString()} on ${data.evaluated_sample_size} held-out comments from ${data.dataset_name}.`
              : 'Metrics use the same held-out evaluation set for a fair comparison.'}
          </p>
        </section>

        <section className="leading-card">
          {selectedModel ? (
            <>
              <p className="leading-eyebrow">
                {selectedModel.id === topModelId
                  ? 'LEADING CANDIDATE'
                  : 'SELECTED CANDIDATE'}
              </p>
              <h3 className="leading-name">{selectedModel.name}</h3>
              <div className="leading-score-row">
                <span className="leading-score">
                  {selectedModel.f1.toFixed(1)}%
                </span>
                <span className="leading-metric-name">Weighted F1</span>
              </div>

              <div className="leading-divider" />

              <p className="leading-why-title">Model details</p>
              <p className="leading-why-body">{selectedModel.rationale}</p>

              <p className="leading-footnote">
                Accuracy {selectedModel.accuracy.toFixed(1)}% · Precision{' '}
                {selectedModel.precision.toFixed(1)}% · Recall{' '}
                {selectedModel.recall.toFixed(1)}%
              </p>
            </>
          ) : (
            <p className="leading-why-body">
              Start the backend API to view real model evaluation scores.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
