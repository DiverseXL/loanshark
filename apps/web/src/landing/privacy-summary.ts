// The plain-language privacy summary on the landing page.
//
// The same facts, one row per action, live in @loanshark/privacy-footprint and
// are rendered on #/privacy. This file is the short version and is the only
// copy the landing page shows. It is a typed constant so a test can refuse
// internal jargon and so the cards cannot drift into hand-written JSX.
//
// Nothing here claims anonymity, private transfers or confidential
// computation. Addresses, amounts and timing are public once a loan exists.

export interface PrivacySummaryCard {
  readonly title: string;
  readonly body: string;
}

export interface PrivacySummary {
  readonly heading: string;
  readonly lede: string;
  readonly cards: readonly PrivacySummaryCard[];
  readonly linkLabel: string;
  readonly linkHref: string;
}

export const PRIVACY_SUMMARY: PrivacySummary = {
  heading: "What's private, and what isn't",
  lede: "Encryption protects what you write. It does not hide that a loan happened.",
  cards: [
    {
      title: "Only the two of you can read it",
      body: "The request (amount, purpose, repayment plan, notes) and the offer (interest, due date, deadlines) are sealed on your own device before they leave it. The server only ever stores scrambled data.",
    },
    {
      title: "The relay server can see who and when",
      body: "Which wallet sent a message to which wallet, at what time, and roughly how big it was. Not what it says.",
    },
    {
      title: "Everyone can see the blockchain part",
      body: "Wallet addresses, the loan amount and interest, the dates, and every payment. Once a loan is proposed its terms are public. We do not claim private transfers.",
    },
  ],
  linkLabel: "Full details for every action",
  linkHref: "#/privacy",
};
