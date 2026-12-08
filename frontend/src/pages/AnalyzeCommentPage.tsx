import { EXAMPLE_COMMENTS, MODEL_LABELS } from '../constants/models';
import { SentimentBadge } from '../components/SentimentBadge';
import { detectCommentLanguage } from '../utils/analyzer';
import type { CommentAnalysis, ModelId, SentimentLabel } from '../types/mixmind';

interface AnalyzeCommentPageProps {
  commentText: string;
  onCommentTextChange: (text: string) => void;
  selectedModel: ModelId;
  onModelChange: (model: ModelId) => void;
  emotionEnabled: boolean;
  onEmotionToggle: (enabled: boolean) => void;
  currentResult: CommentAnalysis | null;
  recentAnalyses: CommentAnalysis[];
  isAnalyzing: boolean;
  onAnalyze: () => void;
  onSelectExample: (comment: string) => void;
  onSelectHistoryItem: (item: CommentAnalysis) => void;
  onClearHistory: () => void;
}

const CONFIDENCE_ORDER: SentimentLabel[] = [
  'Positive',
  'Negative',
  'Neutral',
];

export function AnalyzeCommentPage({
  commentText,
  onCommentTextChange,
  selectedModel,
  onModelChange,
  emotionEnabled,
  onEmotionToggle,
  currentResult,
  recentAnalyses,
  isAnalyzing,
  onAnalyze,
  onSelectExample,
  onSelectHistoryItem,
  onClearHistory,
}: AnalyzeCommentPageProps) {
  const detectedLang = commentText.trim()
    ? `${detectCommentLanguage(commentText)} detected`
    : 'Type a comment to detect language';

  const sentimentVariant = currentResult
    ? currentResult.sentiment.toLowerCase()
    : 'neutral';

  return (
    <div>
      <div className="analyze-top-grid">
        {/* Left: Comment Entry Card */}
        <section className="card comment-entry-card">
          <h2 className="card-title-lg">What does your comment say?</h2>
          <p className="card-subtitle-md">
            Sinhala script, Sinhala transliteration, English, or code-mixed.
          </p>

          <div className="field-header-row">
            <label htmlFor="comment-input" className="field-label">
              Comment
            </label>
            <button
              type="button"
              className="link-btn"
              onClick={() => onCommentTextChange('')}
            >
              Clear
            </button>
          </div>

          <div className="comment-box-wrap">
            <textarea
              id="comment-input"
              className="comment-textarea"
              placeholder="Type or paste a Sinhala–English comment..."
              value={commentText}
              onChange={(e) => onCommentTextChange(e.target.value)}
              maxLength={500}
            />
            <div className="comment-meta-row">
              <span>{detectedLang}</span>
              <span className="char-count">{commentText.length} / 500</span>
            </div>
          </div>

          <p className="examples-label">TRY AN EXAMPLE</p>
          <div className="examples-row">
            <button
              type="button"
              className="example-chip"
              onClick={() => onSelectExample(EXAMPLE_COMMENTS.positive)}
            >
              {EXAMPLE_COMMENTS.positive}
            </button>
            <button
              type="button"
              className="example-chip"
              onClick={() => onSelectExample(EXAMPLE_COMMENTS.negative)}
            >
              {EXAMPLE_COMMENTS.negative}
            </button>
          </div>
          <button
            type="button"
            className="example-chip"
            style={{ marginTop: 8, width: '100%' }}
            onClick={() => onSelectExample(EXAMPLE_COMMENTS.neutral)}
          >
            {EXAMPLE_COMMENTS.neutral}
          </button>

          <div className="section-divider" />

          <div className="entry-footer-row">
            <div className="model-select-group">
              <label htmlFor="analyze-model-select" className="model-mini-label">
                Model
              </label>
              <select
                id="analyze-model-select"
                className="inline-select"
                value={selectedModel}
                onChange={(e) => onModelChange(e.target.value as ModelId)}
              >
                <option value="xlmr_large">{MODEL_LABELS.xlmr_large}</option>
                <option value="xlmr_sinhala">{MODEL_LABELS.xlmr_sinhala}</option>
                <option value="svm">{MODEL_LABELS.svm}</option>
                <option value="nb">{MODEL_LABELS.nb}</option>
              </select>
            </div>

            <label className="emotion-inline-check">
              <input
                type="checkbox"
                checked={emotionEnabled}
                onChange={(e) => onEmotionToggle(e.target.checked)}
              />
              <span>Emotion (Beta)</span>
            </label>

            <button
              type="button"
              className="btn-primary analyze-submit-btn"
              onClick={onAnalyze}
              disabled={!commentText.trim() || isAnalyzing}
            >
              {isAnalyzing ? 'Analyzing...' : 'Analyze comment'}
            </button>
          </div>
        </section>

        {/* Right: Analysis Result Card */}
        <section className="card analysis-result-card">
          <div className="result-header-row">
            <h2 className="card-title-lg">Analysis result</h2>
            <span className="demo-result-pill">
              {currentResult ? currentResult.activeModelUsed : 'Awaiting input'}
            </span>
          </div>

          {currentResult ? (
            <>
              <div className={`sentiment-banner ${sentimentVariant}`}>
                <p className="sentiment-banner-title">
                  {currentResult.sentiment}
                </p>
                <p className="sentiment-banner-desc">
                  {currentResult.explanation}
                </p>
              </div>

              <p className="confidence-heading">SENTIMENT CONFIDENCE</p>

              <div className="confidence-bars">
                {CONFIDENCE_ORDER.map((label) => {
                  const pct = currentResult.breakdown[label];
                  return (
                    <div key={label} className="confidence-row">
                      <span className="confidence-label">{label}</span>
                      <div className="confidence-track">
                        <div
                          className={`confidence-fill ${label.toLowerCase()}`}
                          style={{ width: `${Math.max(1.5, pct)}%` }}
                        />
                      </div>
                      <span className="confidence-pct">{pct.toFixed(1)}%</span>
                    </div>
                  );
                })}
              </div>

              <div className="section-divider" style={{ marginTop: 22 }} />

              <div className="emotion-section">
                <p className="emotion-caption">Detected emotion</p>
                <div className="emotion-value-row">
                  <span className="emotion-value">{currentResult.emotion}</span>
                  <span className="beta-pill">BETA</span>
                </div>
                <p className="emotion-note">
                  Derived from sentiment polarity and lexical emotion cues.
                </p>
              </div>
            </>
          ) : (
            <div className="empty-result-state">
              <p className="empty-state-title">No comment analyzed yet</p>
              <p className="empty-state-sub">
                Type a comment on the left or pick one of the examples to run
                live inference on {MODEL_LABELS[selectedModel]}.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Bottom: Recent Analyses */}
      <section className="card recent-analyses-card">
        <div className="table-card-header">
          <div>
            <h2 className="card-title-lg">Recent analyses</h2>
            <p className="card-subtitle-md">
              Your analyzed comments from this session, all in one place.
            </p>
          </div>
          <button
            type="button"
            className="link-btn"
            onClick={onClearHistory}
            disabled={recentAnalyses.length === 0}
          >
            Clear history
          </button>
        </div>

        <table className="data-table">
          <thead>
            <tr>
              <th style={{ width: '50%' }}>COMMENT</th>
              <th style={{ width: '16%' }}>SENTIMENT</th>
              <th style={{ width: '20%' }}>EMOTION</th>
              <th style={{ width: '14%' }}>CONFIDENCE</th>
            </tr>
          </thead>
          <tbody>
            {recentAnalyses.length === 0 ? (
              <tr>
                <td colSpan={4} className="table-muted-cell">
                  No analyses yet. Enter a comment above and click Analyze
                  comment.
                </td>
              </tr>
            ) : (
              recentAnalyses.map((item, idx) => (
                <tr
                  key={item.id + item.comment + idx}
                  className="recent-row"
                  onClick={() => onSelectHistoryItem(item)}
                  title="Click to inspect this analysis"
                >
                  <td className="table-comment-cell">{item.comment}</td>
                  <td>
                    <SentimentBadge sentiment={item.sentiment} />
                  </td>
                  <td className="table-muted-cell">{item.emotion}</td>
                  <td className="table-bold-cell">
                    {item.confidence.toFixed(1)}%
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        <p className="table-footer-note">
          Showing {recentAnalyses.length} analyzed{' '}
          {recentAnalyses.length === 1 ? 'comment' : 'comments'} · Confidence
          represents model softmax probability.
        </p>
      </section>
    </div>
  );
}
