// The plain-language notice for a hosted copy (Step 15, task 2).
//
// Shown instead of the generic read error when the relay cannot be reached and
// the page is not served from loopback. It states the limitation; it does not
// offer a retry, because retrying cannot succeed.

import { HOSTED_RELAY_MESSAGE } from "./hosted.js";

export function HostedRelayNotice() {
  return (
    <div className="notice" role="status">
      <p>{HOSTED_RELAY_MESSAGE}</p>
    </div>
  );
}
