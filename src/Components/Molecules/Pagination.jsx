import Select from '../Atoms/generalSelect.jsx';
import Icon from '../Atoms/generalIcon.jsx';
import { getPageNumbers } from '../../utils/pagination.js';
import { t } from '../../i18n/index.js';
import '../Molecules/Pagination.css';

// Pagination bar: page size, visible range, page numbers and previous/next.
function Pagination({
  page,
  pageCount,
  pageSize,
  totalItems,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
}) {
  // Nothing to paginate
  if (totalItems <= Math.min(...pageSizeOptions)) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalItems);

  return (
    <nav className="pagination" aria-label={t('Pagination')}>
      <div className="pagination-size">
        <span>{t('Items per page:')}</span>
        <Select
          options={pageSizeOptions.map((size) => ({ value: String(size), label: String(size) }))}
          value={String(pageSize)}
          onChange={(value) => onPageSizeChange(Number(value))}
          label={t('Items per page')}
        />
      </div>

      <span className="pagination-range" aria-live="polite">
        {t('{from}-{to} of {total}', { from, to, total: totalItems })}
      </span>

      <div className="pagination-pages">
        <button
          type="button"
          className="pagination-step"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <Icon name="chevron-left" size={18} />
          {t('Previous')}
        </button>

        {getPageNumbers(page, pageCount).map((number) =>
          typeof number === 'string' ? (
            <span key={number} className="pagination-gap" aria-hidden="true">
              …
            </span>
          ) : (
            <button
              key={number}
              type="button"
              className={`pagination-page${number === page ? ' active' : ''}`}
              aria-current={number === page ? 'page' : undefined}
              aria-label={t('Page {number}', { number })}
              onClick={() => onPageChange(number)}
            >
              {number}
            </button>
          ),
        )}

        <button
          type="button"
          className="pagination-step"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          {t('Next')}
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
    </nav>
  );
}

export default Pagination;
