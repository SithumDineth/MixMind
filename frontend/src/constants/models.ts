import type { ModelId } from '../types/mixmind';

export const MODEL_LABELS: Record<ModelId, string> = {
  xlmr_large: 'XLM-R Large (xlmr_large_model)',
  xlmr_sinhala: 'XLM-R Sinhala (xlmr_sinhala_model)',
  svm: 'TF-IDF + Linear SVM',
  nb: 'Weighted Naive Bayes',
};

export const MODEL_SHORT_LABELS: Record<ModelId, string> = {
  xlmr_large: 'XLM-R Large',
  xlmr_sinhala: 'XLM-R Sinhala',
  svm: 'TF-IDF + SVM',
  nb: 'Weighted NB',
};

export const EXAMPLE_COMMENTS = {
  positive: 'Me phone eka nam supiri!',
  negative: 'Camera quality eka hari weak',
  neutral: 'Ada lecture eka 10 ta thiyenawa',
};

export const CSV_TEMPLATE_CONTENT = `comment,source,language
"Me phone eka nam supiri!",YouTube,Sinhala–English
"Camera quality eka hari weak",Facebook,Sinhala–English
"Ada lecture eka 10 ta thiyenawa",TikTok,Sinhala–English
"Service eka godak hondai",TikTok,Sinhala–English
`;
