import { Router } from "express";
import { getOperatorAnalytics } from "./analytics.service.js";

const analyticsRoute = Router();

analyticsRoute.get("/operator", async (_req, res) => {
  try {
    const data = await getOperatorAnalytics();
    res.json({ success: true, data });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load analytics.";
    res.status(500).json({ success: false, message });
  }
});

export default analyticsRoute;
