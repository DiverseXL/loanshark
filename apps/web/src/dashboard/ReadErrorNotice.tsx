// One failed-read notice for every dashboard page (Step 14c, Task 3).
//
// The plain sentence is the visible message; the raw reason lives inside a
// collapsed "Technical details" block so a normal user is not shown RPC text.

interface ReadErrorNoticeProps {
  readonly reason: string;
  readonly onRetry: () => void;
  readonly busy?: boolean;
}

export function ReadErrorNotice({ reason, onRetry, busy = false }: ReadErrorNoticeProps) {
  return (
    <div className="notice bad-notice" role="alert">
      <p>We could not read the network just now.</p>
      <button type="button" className="button" onClick={onRetry} disabled={busy}>
        {busy ? "Retrying..." : "Retry"}
      </button>
      <details className="tech-details">
        <summary>Technical details</summary>
        <code>{reason}</code>
      </details>
    </div>
  );
}
