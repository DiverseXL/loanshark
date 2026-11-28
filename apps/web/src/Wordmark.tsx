// The wordmark is lower-case and always links home. It is one component so the
// top bar on every route and the landing hero cannot drift apart.

export function Wordmark({ className }: { readonly className?: string }) {
  return (
    <a className={className === undefined ? "wordmark" : `wordmark ${className}`} href="#/">
      loanshark
    </a>
  );
}
