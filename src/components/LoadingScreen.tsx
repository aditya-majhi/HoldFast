export function LoadingScreen() {
  return (
    <main className="loading-screen" aria-live="polite" aria-busy="true">
      <div className="loading-mark" aria-hidden="true">
        H
      </div>
      <p className="eyebrow">HOLDFAST DELIVERY DESK</p>
      <h1>Connecting to your delivery history</h1>
      <p className="loading-copy">
        Holdfast is loading the latest destinations, events, and recovery state.
      </p>
      <div className="loading-track" aria-hidden="true">
        <span />
      </div>
      <p className="loading-status">
        <span className="status-dot" /> Checking live worker status
      </p>
    </main>
  );
}
