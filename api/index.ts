/**
 * Vercel serverless entry point.
 *
 * Vercel never runs `app.listen()` — it builds the `api/` folder into a
 * single Node function. `vercel.json` rewrites every path (`/(.*)`) to this
 * handler, and Express still receives the ORIGINAL request path (e.g.
 * `/api/contact`), so all routes keep their `/api/*` prefixes unchanged.
 *
 * `src/server.ts` remains the local `npm run dev` / `npm start` entry.
 */
import { app } from "../src/app.js";

export default app;
