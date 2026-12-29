// A record sliding out of its sleeve. Same drawing as public/images/logo.svg, tinted with the palette.
function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 34 28" aria-hidden="true">
      <circle cx="22" cy="14" r="11" fill="none" stroke="var(--text)" strokeWidth="2" />
      <circle cx="22" cy="14" r="6.5" fill="none" stroke="var(--text-faint)" strokeWidth="1.5" />
      <rect x="1" y="1" width="22" height="26" rx="3" fill="var(--accent)" />
      <path d="M9 9.2v9.6a.8.8 0 0 0 1.2.7l7.6-4.8a.8.8 0 0 0 0-1.4l-7.6-4.8a.8.8 0 0 0-1.2.7z" fill="var(--on-accent)" />
    </svg>
  );
}

export default BrandMark;
