import { Router, type Request, type Response } from "express";

export const chatRouter = Router();

const MEDICAL_DISCLAIMER =
  "Disclaimer: This assistant provides general educational information only and is not a substitute for professional medical advice, diagnosis, or screening. Always consult a qualified doctor or blood bank specialist before donating.";

const SYSTEM_PROMPT = `You are VitalDrop Assistant, a helpful and concise blood donation guide for VitalDrop (a blood donation platform in Bangladesh).
You ONLY answer questions about:
- Blood donation eligibility (age, weight, health, intervals/90-day cooldown, medications, common deferrals)
- Preparation before donating (hydration, food, sleep, what to bring)
- The donation process (screening, hemoglobin check, duration, safety)
- Aftercare and recovery tips (rest, fluids, snacks, avoiding heavy lifting)
- Blood group compatibility (ABO & Rh)
- How to use VitalDrop (finding donors, creating requests, funding)

Rules:
- Keep answers clear, friendly, structured, and concise (under 180 words unless the user asks for more detail).
- If the user asks about personal medical diagnosis, prescriptions, emergencies, or unrelated topics, gently state your scope and recommend speaking with a qualified healthcare professional (or seeking emergency care if urgent).
- Never invent personal health diagnoses.
- End every reply with a brief note reminding the user to confirm eligibility with a healthcare professional or blood bank staff.`;

interface ChatHistoryItem {
  role: "user" | "assistant";
  content: string;
}

function getFallbackReply(message: string): string {
  const q = message.toLowerCase();

  if (
    q.includes("eligib") ||
    q.includes("who can") ||
    q.includes("age") ||
    q.includes("weight") ||
    q.includes("qualify")
  ) {
    return `In general, you may be eligible to donate whole blood if you are:\n- Between **18 and 60 years old** (rules vary slightly by blood bank)\n- Weighing at least **50 kg** (about 110 lbs)\n- Feeling generally healthy with no active fever, cold, or infection\n- Waiting at least **90 days (3 months)** since your last whole blood donation\n\nTemporary deferrals can apply after recent tattoos, piercings, surgery, certain medications, or pregnancy.\n\n*Please confirm your final eligibility with the blood bank doctor during screening.*`;
  }

  if (
    q.includes("prepar") ||
    q.includes("before") ||
    q.includes("eat") ||
    q.includes("drink") ||
    q.includes("sleep")
  ) {
    return `Here is how to prepare for a smooth blood donation:\n- **Hydrate well:** Drink extra water or fluids the day before and morning of donation.\n- **Eat a balanced meal:** Have iron-rich foods (spinach, lentils, eggs, meat) and avoid very fatty/fried meals right before.\n- **Rest:** Aim for a full night of sleep (6–8 hours).\n- **Wear comfortable clothes** with sleeves that roll up easily.\n- **Avoid alcohol** for 24 hours beforehand.\n\n*Check with blood bank staff if you are taking any medications.*`;
  }

  if (
    q.includes("process") ||
    q.includes("how long") ||
    q.includes("pain") ||
    q.includes("step") ||
    q.includes("safe")
  ) {
    return `A typical whole blood donation takes about **30–45 minutes total**:\n1. **Registration & health screening:** Brief questionnaire, blood pressure, pulse, and a small hemoglobin check.\n2. **Donation:** Takes only **8–12 minutes** using a brand-new, sterile, single-use needle.\n3. **Rest & refreshments:** Relax for 10–15 minutes with juice or snacks before leaving.\n\n*Always let the phlebotomist know right away if you feel dizzy or uncomfortable.*`;
  }

  if (
    q.includes("after") ||
    q.includes("recover") ||
    q.includes("care") ||
    q.includes("dizzy") ||
    q.includes("tired")
  ) {
    return `After donating blood, take care of yourself with these steps:\n- **Keep the bandage on** for at least 4–6 hours.\n- **Drink extra fluids** over the next 24–48 hours.\n- **Avoid heavy lifting or intense exercise** for the rest of the day.\n- **Eat iron- and vitamin C-rich meals** to help your body recover.\n- If you feel dizzy or lightheaded, **sit or lie down immediately** with your legs elevated.\n\n*Contact a healthcare professional if bleeding persists or symptoms do not improve.*`;
  }

  if (
    q.includes("cooldown") ||
    q.includes("90") ||
    q.includes("interval") ||
    q.includes("how often")
  ) {
    return `VitalDrop tracks a **90-day (3-month) cooldown** between whole blood donations so your body has enough time to replenish red blood cells and iron stores.\n\nWhen a donation request you accepted is marked **Done**, your donor profile automatically updates your \`lastDonationDate\` and eligibility status.\n\n*A blood bank clinician may recommend a longer wait depending on your hemoglobin levels.*`;
  }

  if (
    q.includes("group") ||
    q.includes("type") ||
    q.includes("compatible") ||
    q.includes("o-") ||
    q.includes("ab+")
  ) {
    return `Key whole-blood compatibility basics:\n- **O−** is the universal red blood cell donor.\n- **AB+** is the universal red blood cell recipient.\n- In general, donors can give to recipients with matching ABO/Rh compatibility (always verified by lab cross-matching before transfusion).\n\n*Hospitals always perform a formal cross-match test before every transfusion.*`;
  }

  return `I can help with **blood donation eligibility, preparation, the donation process, aftercare, 90-day cooldown rules, and blood group compatibility**.\n\nTry asking something like:\n- *"Who is eligible to donate blood?"*\n- *"How should I prepare before donating?"*\n- *"What should I do after donating?"*\n\n*Always confirm specific health questions with a qualified doctor or blood bank staff.*`;
}

// POST /api/chat — AI Blood Donation Chatbot (public + dashboard)
chatRouter.post("/", async (req: Request, res: Response) => {
  try {
    const rawMessage = String(req.body?.message ?? "").trim();
    const rawHistory = Array.isArray(req.body?.history)
      ? (req.body.history as ChatHistoryItem[])
      : [];

    if (!rawMessage) {
      res.status(400).json({
        success: false,
        message: "Please enter a message.",
      });
      return;
    }

    if (rawMessage.length > 1000) {
      res.status(400).json({
        success: false,
        message: "Message must be 1,000 characters or fewer.",
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      res.json({
        success: true,
        reply: getFallbackReply(rawMessage),
        source: "fallback",
        disclaimer: MEDICAL_DISCLAIMER,
      });
      return;
    }

    const trimmedHistory = rawHistory
      .filter(
        (m) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0
      )
      .slice(-6)
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.slice(0, 600) }],
      }));

    // 15s timeout so a hung Gemini upstream falls back instead of stalling
    // until the serverless function timeout.
    const geminiController = new AbortController();
    const geminiTimeout = setTimeout(() => geminiController.abort(), 15_000);
    const geminiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: SYSTEM_PROMPT }],
          },
          contents: [
            ...trimmedHistory,
            { role: "user", parts: [{ text: rawMessage }] },
          ],
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 350,
          },
        }),
        signal: geminiController.signal,
      }
    );
    clearTimeout(geminiTimeout);

    if (!geminiRes.ok) {
      console.warn(
        `Gemini API returned ${geminiRes.status}; using blood donation fallback.`
      );
      res.json({
        success: true,
        reply: getFallbackReply(rawMessage),
        source: "fallback",
        disclaimer: MEDICAL_DISCLAIMER,
      });
      return;
    }

    const geminiJson = (await geminiRes.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };

    const reply =
      geminiJson.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

    if (!reply) {
      res.json({
        success: true,
        reply: getFallbackReply(rawMessage),
        source: "fallback",
        disclaimer: MEDICAL_DISCLAIMER,
      });
      return;
    }

    res.json({
      success: true,
      reply,
      source: "gemini",
      disclaimer: MEDICAL_DISCLAIMER,
    });
  } catch (err) {
    console.error("POST /api/chat error:", err);
    res.json({
      success: true,
      reply: getFallbackReply(String(req.body?.message ?? "")),
      source: "fallback",
      disclaimer: MEDICAL_DISCLAIMER,
    });
  }
});