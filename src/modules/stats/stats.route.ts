import { Router, Request, Response } from "express";
import { getDB } from "../../config/db.js";
import { verifyToken, verifyAdminOrVolunteer } from "../../middlewares/auth.js";

export const statsRouter = Router();

/**
 * GET /api/dashboard/stats
 * Admin & Volunteer KPI cards + Optional Task 3 (daily / weekly / monthly request chart).
 */
statsRouter.get(
  "/stats",
  verifyToken,
  verifyAdminOrVolunteer,
  async (_req: Request, res: Response) => {
    try {
      const db = getDB();
      const requestsCol = db.collection("donationRequests");

      const [totalUsers, totalRequests, fundingAgg, dailyAgg, weeklyAgg, monthlyAgg] =
        await Promise.all([
          db.collection("user").countDocuments({}),
          requestsCol.countDocuments({}),
          db
            .collection("fundings")
            .aggregate<{ total: number }>([
              {
                $match: {
                  $or: [
                    { status: { $in: ["paid", "succeeded", "completed", "VALID"] } },
                    { status: { $exists: false } },
                  ],
                },
              },
              { $group: { _id: null, total: { $sum: "$amount" } } },
            ])
            .toArray(),
          // Daily (last 14 days)
          requestsCol
            .aggregate<{ _id: string; count: number }>([
              {
                $match: {
                  createdAt: {
                    $gte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
                  },
                },
              },
              {
                $group: {
                  _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ])
            .toArray(),
          // Weekly (last 12 weeks)
          requestsCol
            .aggregate<{ _id: string; count: number }>([
              {
                $match: {
                  createdAt: {
                    $gte: new Date(Date.now() - 84 * 24 * 60 * 60 * 1000),
                  },
                },
              },
              {
                $group: {
                  _id: { $dateToString: { format: "%G-W%V", date: "$createdAt" } },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ])
            .toArray(),
          // Monthly (last 12 months)
          requestsCol
            .aggregate<{ _id: string; count: number }>([
              {
                $match: {
                  createdAt: {
                    $gte: new Date(Date.now() - 365 * 24 * 60 * 60 * 1000),
                  },
                },
              },
              {
                $group: {
                  _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
                  count: { $sum: 1 },
                },
              },
              { $sort: { _id: 1 } },
            ])
            .toArray(),
        ]);

      const totalFunding = Number((fundingAgg[0]?.total ?? 0).toFixed(2));

      res.status(200).json({
        success: true,
        data: {
          totalUsers,
          totalFunding,
          totalRequests,
          charts: {
            daily: dailyAgg.map((row) => ({ label: row._id, count: row.count })),
            weekly: weeklyAgg.map((row) => ({ label: row._id, count: row.count })),
            monthly: monthlyAgg.map((row) => ({ label: row._id, count: row.count })),
          },
        },
      });
    } catch (error) {
      console.error("Failed to fetch dashboard stats:", error);
      res.status(500).json({
        success: false,
        message: "Failed to load dashboard statistics.",
      });
    }
  }
);