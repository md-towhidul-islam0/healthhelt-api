import { Router } from "express";
import { requireJwt } from "../../middleware/auth.middleware.js";
import bookingController from "./booking.controller.js";

/**
 * JWT-protected slot lookup mounted at /api/slots.
 * GET /api/slots?scheduleId=<id>&appointmentDate=YYYY-MM-DD
 */
const slotRoute = Router();

slotRoute.get("/", requireJwt, bookingController.getPaidSlots);

export default slotRoute;
