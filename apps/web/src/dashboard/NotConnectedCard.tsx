// Single card rendered when nobody is connected (Addendum Rule 5).
// Never show "not read yet", "Nothing has been read yet" or red styling for a state
// that is not an error.

export function NotConnectedCard({ onConnect }: { readonly onConnect: () => void }) {
  return (
    <section className="card not-connected-card">
      <h2>Connect your wallet to get started</h2>
      <p>
        loanshark lets two people agree a loan in private and settle it with test tokens. Your
        wallet is your login. Use your Ethereum account in QoreX.
      </p>
      <button type="button" className="button primary" onClick={onConnect}>
        Connect QoreX wallet
      </button>
    </section>
  );
}
