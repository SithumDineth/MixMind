import type { SentimentLabel } from '../types/mixmind';

interface SentimentBadgeProps {
  sentiment: SentimentLabel;
  showDot?: boolean;
}

export function SentimentBadge({
  sentiment,
  showDot = false,
}: SentimentBadgeProps) {
  const variant = sentiment.toLowerCase();
  return (
    <span className={`sentiment-pill ${variant} ${showDot ? 'compact' : ''}`}>
      {showDot && <span className="sentiment-dot" aria-hidden="true" />}
      {sentiment}
    </span>
  );
}
