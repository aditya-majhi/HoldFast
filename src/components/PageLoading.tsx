export function PageLoading({ label }: { label: string }) {
  return (
    <div
      className="page-loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="page-loading-spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}
