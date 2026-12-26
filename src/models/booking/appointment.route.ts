import { Router } from "express";
import { requireJwt } from "../../middleware/auth.middleware.js";
import bookingController from "./booking.controller.js";

/**
 * JWT-protected appointment routes mounted at /api/appointments
 * (and also available under /api/v1/appointments).
 */
const appointmentRoute = Router();

appointmentRoute.use(requireJwt);
appointmentRoute.post("/", bookingController.createBooking);
appointmentRoute.get("/", bookingController.getMyBookings);
appointmentRoute.get("/my", bookingController.getMyBookings);
appointmentRoute.get("/:id", bookingController.getBookingById);
appointmentRoute.post("/:id/checkout", bookingController.validateForCheckout);
appointmentRoute.post("/:id/verify-payment", bookingController.verifyPayment);

export default appointmentRoute;
