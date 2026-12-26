const labels: Record<string, string> = {
  delivered: "Delivered",
  retrying: "Retrying",
  queued: "Queued",
  leased: "Sending",
  exhausted: "Needs attention",
  healthy: "Healthy",
  unavailable: "Unavailable",
  slow: "Slow receiver",
  waiting: "No attempts yet",
};

export function StatusPill({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  return (
    <span className={`pill ${String(status).replace("_", "-")}`}>
      {label ?? labels[status] ?? String(status).replaceAll("_", " ")}
    </span>
  );
}
