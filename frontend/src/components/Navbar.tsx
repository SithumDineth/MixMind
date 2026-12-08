import type { PageId } from '../types/mixmind';

interface NavbarProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  backendOnline: boolean | null;
  deviceLabel: string;
  languageMode: 'EN / SI' | 'EN' | 'SI';
  onCycleLanguage: () => void;
}

const NAV_ITEMS: { id: PageId; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'analyze', label: 'Analyze comment' },
  { id: 'upload', label: 'Upload CSV' },
  { id: 'models', label: 'Model comparison' },
  { id: 'reports', label: 'Reports' },
];

export function Navbar({
  currentPage,
  onNavigate,
  backendOnline,
  deviceLabel,
  languageMode,
  onCycleLanguage,
}: NavbarProps) {
  const statusText =
    backendOnline === null
      ? 'Checking API...'
      : backendOnline
      ? `API online · ${deviceLabel.toUpperCase()}`
      : 'API offline';

  return (
    <header className="top-nav">
      <div className="top-nav-inner">
        <button
          type="button"
          className="brand-btn"
          onClick={() => onNavigate('dashboard')}
        >
          <span className="brand-title">MixMind</span>
          <span className="brand-subtitle">Sinhala–English analysis</span>
        </button>

        <nav className="nav-links" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`nav-item ${currentPage === item.id ? 'active' : ''}`}
              onClick={() => onNavigate(item.id)}
              aria-current={currentPage === item.id ? 'page' : undefined}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="workspace-controls">
          <span className="workspace-status">
            <span
              className={`status-dot ${
                backendOnline === null
                  ? 'checking'
                  : backendOnline
                  ? 'online'
                  : 'offline'
              }`}
              aria-hidden="true"
            />
            {statusText}
          </span>
          <button
            type="button"
            className="lang-pill"
            onClick={onCycleLanguage}
            title="Filter or toggle script view"
          >
            {languageMode}
          </button>
        </div>
      </div>
    </header>
  );
}
