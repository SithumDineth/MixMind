import type {
  CommentAnalysis,
  SentimentLabel,
  TermFrequency,
} from '../types/mixmind';

const SINHALA_TRANSLIT_WORDS = [
  'eka',
  'nam',
  'supiri',
  'hari',
  'ada',
  'ta',
  'thiyenawa',
  'godak',
  'hondai',
  'aparade',
  'patta',
  'lassanai',
  'heta',
  'karanawa',
  'una',
  'na',
  'eth',
  'madi',
  'wadak',
  'me',
  'oyata',
  'api',
  'mage',
  'ekak',
  'salli',
];

const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'to', 'of', 'and',
  'in', 'that', 'it', 'for', 'on', 'with', 'as', 'at', 'by', 'this', 'but',
  'or', 'not', 'eka', 'nam', 'me', 'ta', 'wa', 'hari', 'godak', 'tikak',
  'eth', 'namuth', 'url',
]);

export function detectCommentLanguage(text: string): string {
  const lower = text.toLowerCase();
  const hasSinhalaScript = /[\u0D80-\u0DFF]/.test(text);
  const tokens = lower.split(/[^a-z0-9]+/).filter(Boolean);
  const sinhalaMatches = tokens.filter((t) =>
    SINHALA_TRANSLIT_WORDS.includes(t)
  ).length;

  if (hasSinhalaScript && tokens.length > 0) {
    return 'Sinhala–English';
  }
  if (hasSinhalaScript) {
    return 'Sinhala';
  }
  if (sinhalaMatches >= 1 && tokens.length > sinhalaMatches) {
    return 'Sinhala–English';
  }
  if (sinhalaMatches >= 1) {
    return 'Sinhala transliteration';
  }
  return 'English';
}

export function extractTopTermsClient(
  results: CommentAnalysis[],
  targetSentiment: SentimentLabel,
  limit = 5
): TermFrequency[] {
  const counts = new Map<string, number>();

  for (const row of results) {
    if (row.sentiment !== targetSentiment) continue;
    const tokens = row.comment
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
    for (const tok of tokens) {
      counts.set(tok, (counts.get(tok) ?? 0) + 1);
    }
  }

  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, count], idx) => ({
      rank: idx + 1,
      term,
      count,
    }));
}

function parseCsvLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  values.push(current.trim());
  return values;
}

export function parseCsvText(csvText: string) {
  const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  if (lines.length === 0) {
    return { columns: ['comment'], rows: [] as Record<string, string>[], skipped: 0 };
  }

  const headerLine = lines[0]?.trim();
  if (!headerLine) {
    return { columns: ['comment'], rows: [] as Record<string, string>[], skipped: 0 };
  }

  const columns = parseCsvLine(headerLine).map(
    (col, idx) => col.replace(/^\uFEFF/, '') || `column_${idx + 1}`
  );
  const rows: Record<string, string>[] = [];
  let skipped = 0;

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i];
    if (!rawLine || !rawLine.trim()) {
      if (i < lines.length - 1) skipped++;
      continue;
    }
    const cells = parseCsvLine(rawLine);
    const hasContent = cells.some((c) => c.trim().length > 0);
    if (!hasContent) {
      skipped++;
      continue;
    }
    const record: Record<string, string> = {};
    columns.forEach((col, idx) => {
      record[col] = cells[idx] ?? '';
    });
    rows.push(record);
  }

  return { columns, rows, skipped };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export interface ExportableAnalysis extends CommentAnalysis {
  predictionType?: 'CSV' | 'Regular';
}

export function exportResultsToCsv(
  rows: ExportableAnalysis[],
  filename: string,
  defaultPredictionType: 'CSV' | 'Regular' | 'Session' = 'Session'
) {
  const header = [
    'id',
    'prediction_type',
    'comment',
    'source',
    'language',
    'sentiment',
    'emotion',
    'confidence',
    'model',
  ];
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.id,
        r.predictionType ?? defaultPredictionType,
        r.comment,
        r.source,
        r.language,
        r.sentiment,
        r.emotion,
        `${r.confidence.toFixed(1)}%`,
        r.activeModelUsed,
      ]
        .map(escapeCell)
        .join(',')
    ),
  ];

  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
