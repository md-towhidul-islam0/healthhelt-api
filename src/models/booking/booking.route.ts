import { Router } from "express";
import { requireJwt } from "../../middleware/auth.middleware.js";
import bookingController from "./booking.controller.js";

const bookingRoute = Router();

bookingRoute.post("/", requireJwt, bookingController.createBooking);
bookingRoute.get("/my", requireJwt, bookingController.getMyBookings);
// Legacy public slot lookup used by the public doctor profile page.
bookingRoute.get("/slots", bookingController.getPaidSlots);
bookingRoute.get("/:id", requireJwt, bookingController.getBookingById);
bookingRoute.post("/:id/checkout", requireJwt, bookingController.validateForCheckout);
// Called server-to-server by the Next.js payment routes; guarded by
// INTERNAL_API_SECRET when configured.
bookingRoute.post("/:id/verify-payment", bookingController.verifyPayment);

export default bookingRoute;
