interface PageHeaderProps {
  title: string;
  subtitle: string;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: () => void;
  badgeLabel: string;
}

export function PageHeader({
  title,
  subtitle,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  badgeLabel,
}: PageHeaderProps) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-title">{title}</h1>
        <p className="page-subtitle">{subtitle}</p>
      </div>

      <div className="page-header-actions">
        <form
          className="search-input-wrap"
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit();
          }}
        >
          <input
            type="search"
            className="header-search-input"
            placeholder="Search comments, datasets, or reports..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            aria-label="Search comments, datasets, or reports"
          />
        </form>
        <span className="sample-badge">{badgeLabel}</span>
      </div>
    </div>
  );
}
