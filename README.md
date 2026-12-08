# MixMind

Sinhala–English code-mixed sentiment and emotion analysis web application built with **FastAPI**, **PyTorch / Hugging Face Transformers**, **scikit-learn**, and **React + TypeScript (Vite)**.

MixMind classifies comments across **3 sentiment classes** (`Positive`, `Negative`, `Neutral`) with optional emotion detection (`Happiness`, `Anger`, `Sadness`, `Fear`), supports single-comment live inference, batch CSV analysis with persistent results, held-out model benchmarking, and filtered CSV report exports.

## Features

- **Dashboard**: View sentiment distribution, top positive/negative terms, and model comparison metrics, with a selector to switch between **CSV prediction results** and **Regular comment results** (persisted across page refreshes).
- **Analyze Comment**: Real-time single-comment sentiment & emotion inference with per-class confidence breakdown and explanations.
- **Upload CSV**: Drag-and-drop UTF-8 CSV batch inference (or load the built-in project dataset), preview parsed rows, and persist analyzed results.
- **Model Comparison**: Compare **XLM-R Sinhala**, **XLM-R Large**, **TF-IDF + Linear SVM**, and **Weighted Naive Bayes** on held-out stratified splits (`combined_cleaned_sentiment_dataset.csv` and `cleaned_sentiment_dataset.csv`).
- **Reports**: Search and filter CSV predictions, regular comment predictions, or both combined, and export either or both sets to CSV.

## Project Structure

```text
MixMind/
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI routes & CSV analysis persistence
│   │   ├── model_service.py   # XLM-R, SVM, and Naive Bayes inference & evaluation
│   │   ├── preprocessing.py   # Text cleaning, language detection, emotion & term extraction
│   │   └── schemas.py         # Pydantic request/response schemas
│   ├── .cache/                # Precomputed 3-class evaluation caches
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/        # Navbar, PageHeader, SentimentBadge
│   │   ├── constants/         # Model labels, example prompts, CSV template
│   │   ├── pages/             # Dashboard, AnalyzeComment, UploadCsv, ModelComparison, Reports
│   │   ├── styles/            # Design tokens & app styles
│   │   ├── types/             # TypeScript interfaces
│   │   └── utils/             # API client & CSV parser/exporter
│   ├── package.json
│   └── vite.config.ts         # Proxies /api to http://127.0.0.1:8000
├── datasets/
│   ├── original/              # Raw annotated dataset
│   └── processed/             # Cleaned 3-class sentiment datasets
├── models/                    # Trained ML & transformer models (see models/README.md)
└── notebooks/                 # Dataset cleanup & preprocessing notebooks
```

## Models

1. **XLM-R Large** (`models/xlmr_large_model/`) — 24-layer XLM-RoBERTa Large classifier
2. **XLM-R Sinhala** (`models/xlmr_sinhala_model/`) — Fine-tuned Sinhala XLM-RoBERTa classifier
3. **TF-IDF + Linear SVM** (`models/best_linear_svm.pkl`, `models/best_tfidf_vectorizer.pkl`)
4. **Weighted Naive Bayes** (`models/weighted_nb.pkl`, `models/tfidf_vectorizer.pkl`)

> Note: Large transformer `.safetensors` weights exceed GitHub's 100 MB file limit and are excluded via `.gitignore`. See [`models/README.md`](models/README.md) for setup details.

## Getting Started

### Prerequisites

- **Python** 3.11+ (tested with Python 3.13)
- **Node.js** 18+ and `npm`

### 1. Backend Setup (FastAPI)

From the project root (`MixMind/`):

```powershell
python -m venv venv
venv\Scripts\python.exe -m pip install -r backend/requirements.txt
venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8000 --reload
```

Verify the backend is running at `http://127.0.0.1:8000/api/health`.

### 2. Frontend Setup (React + Vite)

In a second terminal, from `MixMind/frontend`:

```powershell
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite (typically `http://localhost:5173`).

### Production Frontend Build

```powershell
cd frontend
npm run build
```

## API Endpoints

- `GET /api/health` — Backend status, device (`cpu`/`cuda`), and loaded model states
- `GET /api/models` — List available models
- `POST /api/analyze` — Analyze a single comment
- `POST /api/analyze-csv` — Batch analyze an uploaded CSV file
- `POST /api/dataset/load-project` — Analyze a sample from the processed project dataset
- `GET /api/dataset/latest` / `DELETE /api/dataset/latest` — Retrieve or clear persisted CSV analysis results
- `GET /api/model-comparison` / `POST /api/model-comparison/run` — Retrieve or recompute 3-class evaluation metrics
