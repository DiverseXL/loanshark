export type Countdown =
  | {
      readonly status: "future";
      readonly seconds: number;
      readonly text: string;
      readonly approximate: boolean;
    }
  | {
      readonly status: "passed";
      readonly seconds: number;
      readonly text: "passed";
      readonly approximate: boolean;
    }
  | { readonly status: "unknown"; readonly reason: string };
