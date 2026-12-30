import crypto from "crypto";
import { Router, type Request, type Response } from "express";
import Stripe from "stripe";

import { getDB } from "../../config/db.js";
import { verifyToken } from "../../middlewares/auth.js";
import { validateCreatePayment } from "./funding.validation.js";

export const fundingRouter = Router();

const FUNDING_COLLECTION = "fundings";
let indexEnsured = false;

async function getFundingsCollection() {
  const db = getDB();
  const col = db.collection(FUNDING_COLLECTION);
  if (!indexEnsured) {
    await col.createIndex({ transactionId: 1 }, { unique: true });
    indexEnsured = true;
  }
  return col;
}

function getClientBaseUrl(): string {
  const raw = process.env.CLIENT_URL || "http://localhost:3000";
  return raw.split(",")[0].trim().replace(/\/$/, "");
}

function getServerBaseUrl(): string {
  return (process.env.SERVER_URL || "http://localhost:5000")
    .trim()
    .replace(/\/$/, "");
}

function getSslcBaseUrl(): string {
  return process.env.SSLC_IS_LIVE === "true"
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
}

function getStripeClient(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) {
    throw new Error("Stripe is not configured on the server.");
  }
  return new Stripe(key);
}

interface AuthenticatedUser {
  _id?: { toString(): string };
  id?: string;
  name?: string;
  email?: string;
}

function getReqUser(req: Request): AuthenticatedUser | undefined {
  return (req as Request & { user?: AuthenticatedUser }).user;
}

async function upsertCompletedFunding(record: {
  transactionId: string;
  provider: "sslcommerz" | "stripe";
  amount: number;
  currency: string;
  userId: string;
  donorName: string;
  donorEmail: string;
  gatewayRef?: string;
}) {
  const col = await getFundingsCollection();
  const now = new Date();

  await col.updateOne(
    { transactionId: record.transactionId },
    {
      $setOnInsert: {
        transactionId: record.transactionId,
        provider: record.provider,
        amount: record.amount,
        currency: record.currency,
        userId: record.userId,
        donorName: record.donorName,
        donorEmail: record.donorEmail,
        gatewayRef: record.gatewayRef || "",
        status: "completed",
        createdAt: now,
      },
    },
    { upsert: true }
  );
}

// GET /api/fundings — paginated list + total amount (private)
fundingRouter.get("/", verifyToken, async (req: Request, res: Response) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const skip = (page - 1) * limit;

    const col = await getFundingsCollection();
    const filter = { status: "completed" };

    const [items, total, sumAgg] = await Promise.all([
      col.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
      col.countDocuments(filter),
      col
        .aggregate([
          { $match: filter },
          { $group: { _id: null, totalAmount: { $sum: "$amount" } } },
        ])
        .toArray(),
    ]);

    const totalAmount = Number(sumAgg[0]?.totalAmount ?? 0);

    res.json({
      success: true,
      data: items,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        totalAmount,
      },
    });
  } catch (err) {
    console.error("GET /api/fundings error:", err);
    res.status(500).json({
      success: false,
      message: "Failed to load funding records.",
    });
  }
});

// POST /api/fundings/create-payment — create Stripe or SSLCommerz checkout URL
fundingRouter.post(
  "/create-payment",
  verifyToken,
  async (req: Request, res: Response) => {
    try {
      const validation = validateCreatePayment(req.body);
      if (!validation.ok) {
        res.status(400).json({ success: false, message: validation.message });
        return;
      }

      const { amount, provider } = validation.data;
      const user = getReqUser(req);
      const userId = user?.id || user?._id?.toString() || "";
      const donorName = user?.name || "VitalDrop Supporter";
      const donorEmail = user?.email || "";

      if (!donorEmail) {
        res.status(401).json({
          success: false,
          message: "Authenticated user email is required.",
        });
        return;
      }

      const transactionId = `VD-${Date.now()}-${crypto
        .randomUUID()
        .slice(0, 8)}`;
      const clientUrl = getClientBaseUrl();
      const serverUrl = getServerBaseUrl();

      // ---- STRIPE ----
      if (provider === "stripe") {
        const stripe = getStripeClient();
        const session = await stripe.checkout.sessions.create({
          mode: "payment",
          customer_email: donorEmail,
          line_items: [
            {
              price_data: {
                currency: "bdt",
                product_data: {
                  name: "VitalDrop Funding Contribution",
                  description: "Supporting blood donation drives and donor outreach",
                },
                unit_amount: Math.round(amount * 100),
              },
              quantity: 1,
            },
          ],
          metadata: {
            transactionId,
            userId,
            donorName,
            donorEmail,
            amount: String(amount),
          },
          success_url: `${clientUrl}/funding?status=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
          cancel_url: `${clientUrl}/funding?status=canceled&provider=stripe`,
        });

        res.json({
          success: true,
          provider: "stripe",
          transactionId,
          url: session.url,
        });
        return;
      }

      // ---- SSLCOMMERZ ----
      const storeId = process.env.SSLC_STORE_ID;
      const storePass = process.env.SSLC_STORE_PASS;
      if (!storeId || !storePass) {
        res.status(500).json({
          success: false,
          message: "SSLCommerz is not configured on the server.",
        });
        return;
      }

      const params = new URLSearchParams({
        store_id: storeId,
        store_passwd: storePass,
        total_amount: amount.toFixed(2),
        currency: "BDT",
        tran_id: transactionId,
        success_url: `${serverUrl}/api/fundings/sslcommerz/success`,
        fail_url: `${serverUrl}/api/fundings/sslcommerz/fail`,
        cancel_url: `${serverUrl}/api/fundings/sslcommerz/cancel`,
        ipn_url: `${serverUrl}/api/fundings/sslcommerz/ipn`,
        shipping_method: "NO",
        product_name: "VitalDrop Funding",
        product_category: "Donation",
        product_profile: "non-physical-goods",
        cus_name: donorName,
        cus_email: donorEmail,
        cus_add1: "Dhaka",
        cus_city: "Dhaka",
        cus_country: "Bangladesh",
        cus_phone: "01700000000",
        value_a: userId,
        value_b: donorName,
        value_c: donorEmail,
      });

      const sslcRes = await fetch(`${getSslcBaseUrl()}/gwprocess/v4/api.php`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      });

      const sslcJson = (await sslcRes.json()) as {
        status?: string;
        GatewayPageURL?: string;
        failedreason?: string;
      };

      if (sslcJson.status !== "SUCCESS" || !sslcJson.GatewayPageURL) {
        res.status(502).json({
          success: false,
          message:
            sslcJson.failedreason ||
            "Could not initialize SSLCommerz payment session.",
        });
        return;
      }

      res.json({
        success: true,
        provider: "sslcommerz",
        transactionId,
        url: sslcJson.GatewayPageURL,
      });
    } catch (err) {
      console.error("POST /api/fundings/create-payment error:", err);
      res.status(500).json({
        success: false,
        message:
          err instanceof Error
            ? err.message
            : "Failed to initiate payment session.",
      });
    }
  }
);

// GET /api/fundings/stripe/verify?session_id=... — idempotent Stripe verification
fundingRouter.get(
  "/stripe/verify",
  verifyToken,
  async (req: Request, res: Response) => {
    try {
      const sessionId = String(req.query.session_id ?? "").trim();
      if (!sessionId) {
        res
          .status(400)
          .json({ success: false, message: "Missing Stripe session_id." });
        return;
      }

      const stripe = getStripeClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);

      if (session.payment_status !== "paid") {
        res.status(400).json({
          success: false,
          message: "Payment has not been completed yet.",
        });
        return;
      }

      const meta = session.metadata ?? {};
      const transactionId = meta.transactionId || session.id;
      const amount =
        Number(meta.amount) || Number(session.amount_total ?? 0) / 100;

      await upsertCompletedFunding({
        transactionId,
        provider: "stripe",
        amount,
        currency: (session.currency || "bdt").toUpperCase(),
        userId: meta.userId || "",
        donorName: meta.donorName || session.customer_details?.name || "Supporter",
        donorEmail:
          meta.donorEmail || session.customer_details?.email || "",
        gatewayRef: session.id,
      });

      res.json({
        success: true,
        message: "Stripe payment verified.",
        data: { transactionId, amount, provider: "stripe" },
      });
    } catch (err) {
      console.error("GET /api/fundings/stripe/verify error:", err);
      res.status(500).json({
        success: false,
        message: "Could not verify Stripe payment.",
      });
    }
  }
);

async function validateAndSaveSslc(body: Record<string, unknown>) {
  const valId = String(body.val_id ?? "").trim();
  const tranId = String(body.tran_id ?? "").trim();
  if (!valId || !tranId) {
    return { ok: false as const, tranId };
  }

  const storeId = process.env.SSLC_STORE_ID;
  const storePass = process.env.SSLC_STORE_PASS;
  if (!storeId || !storePass) {
    return { ok: false as const, tranId };
  }

  const verifyUrl = `${getSslcBaseUrl()}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(
    valId
  )}&store_id=${encodeURIComponent(storeId)}&store_passwd=${encodeURIComponent(
    storePass
  )}&format=json`;

  const verifyRes = await fetch(verifyUrl);
  const verifyJson = (await verifyRes.json()) as {
    status?: string;
    tran_id?: string;
    amount?: string;
    currency?: string;
    value_a?: string;
    value_b?: string;
    value_c?: string;
    val_id?: string;
  };

  if (verifyJson.status !== "VALID" && verifyJson.status !== "VALIDATED") {
    return { ok: false as const, tranId };
  }

  await upsertCompletedFunding({
    transactionId: verifyJson.tran_id || tranId,
    provider: "sslcommerz",
    amount: Number(verifyJson.amount ?? body.amount ?? 0),
    currency: (verifyJson.currency || "BDT").toUpperCase(),
    userId: String(verifyJson.value_a ?? body.value_a ?? ""),
    donorName: String(verifyJson.value_b ?? body.value_b ?? "Supporter"),
    donorEmail: String(verifyJson.value_c ?? body.value_c ?? ""),
    gatewayRef: verifyJson.val_id || valId,
  });

  return { ok: true as const, tranId: verifyJson.tran_id || tranId };
}

// SSLCommerz callbacks (form-urlencoded POST)
fundingRouter.post("/sslcommerz/success", async (req: Request, res: Response) => {
  const clientUrl = getClientBaseUrl();
  try {
    const result = await validateAndSaveSslc(
      (req.body ?? {}) as Record<string, unknown>
    );
    if (!result.ok) {
      res.redirect(
        `${clientUrl}/funding?status=failed&provider=sslcommerz&tran_id=${encodeURIComponent(
          result.tranId
        )}`
      );
      return;
    }

    res.redirect(
      `${clientUrl}/funding?status=success&provider=sslcommerz&tran_id=${encodeURIComponent(
        result.tranId
      )}`
    );
  } catch (err) {
    console.error("SSLCommerz success callback error:", err);
    res.redirect(`${clientUrl}/funding?status=failed&provider=sslcommerz`);
  }
});

fundingRouter.post("/sslcommerz/fail", (_req: Request, res: Response) => {
  res.redirect(`${getClientBaseUrl()}/funding?status=failed&provider=sslcommerz`);
});

fundingRouter.post("/sslcommerz/cancel", (_req: Request, res: Response) => {
  res.redirect(
    `${getClientBaseUrl()}/funding?status=canceled&provider=sslcommerz`
  );
});

fundingRouter.post("/sslcommerz/ipn", async (req: Request, res: Response) => {
  try {
    await validateAndSaveSslc((req.body ?? {}) as Record<string, unknown>);
    res.status(200).json({ success: true });
  } catch (err) {
    console.error("SSLCommerz IPN error:", err);
    res.status(500).json({ success: false });
  }
});