export type FundingProvider = "sslcommerz" | "stripe";

export interface ValidatedFundingInput {
  amount: number;
  provider: FundingProvider;
}

export function validateCreatePayment(
  body: unknown
): { ok: true; data: ValidatedFundingInput } | { ok: false; message: string } {
  const input = (body ?? {}) as Record<string, unknown>;
  const amount = Number(input.amount);
  const provider = String(input.provider ?? "").toLowerCase();

  if (!Number.isFinite(amount) || amount < 10 || amount > 1_000_000) {
    return {
      ok: false,
      message: "Amount must be a number between 10 and 1,000,000 BDT.",
    };
  }

  if (provider !== "sslcommerz" && provider !== "stripe") {
    return {
      ok: false,
      message: 'Provider must be either "sslcommerz" or "stripe".',
    };
  }

  if (provider === "stripe" && amount < 100) {
    return {
      ok: false,
      message: "Minimum amount for Stripe Checkout is 100 BDT.",
    };
  }

  return {
    ok: true,
    data: {
      amount: Math.round(amount * 100) / 100,
      provider,
    },
  };
}