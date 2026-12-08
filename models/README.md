# Models Directory

This folder holds the trained models used by the MixMind FastAPI backend (`backend/app/model_service.py`).

## Active Models

| Model ID | Location | Notes |
| --- | --- | --- |
| `xlmr_large` | `models/xlmr_large_model/` | Expects `config.json`, `tokenizer.json`, `tokenizer_config.json`, and `model-001.safetensors` (or `model.safetensors`) |
| `xlmr_sinhala` | `models/xlmr_sinhala_model/` | Expects `config.json`, `tokenizer.json`, `tokenizer_config.json`, and `model.safetensors` |
| `svm` | `models/best_linear_svm.pkl` + `models/best_tfidf_vectorizer.pkl` | Included in repository |
| `nb` | `models/weighted_nb.pkl` + `models/tfidf_vectorizer.pkl` | Included in repository |

> Large transformer weights (`*.safetensors`, `*.bin`, `tokenizer.json`) are excluded from Git via `.gitignore` due to GitHub's 100 MB file-size limit. Copy your trained `xlmr_large_model` and `xlmr_sinhala_model` weight files into those folders locally before running transformer inference. If only the `.pkl` models are present, `svm` and `nb` remain available.
