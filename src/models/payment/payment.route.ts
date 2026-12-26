import { Router } from "express";
import { requireJwt } from "../../middleware/auth.middleware.js";
import paymentController from "./payment.controller.js";

const paymentRoute = Router();

paymentRoute.use(requireJwt);
paymentRoute.get("/my", paymentController.getMyPayments);
paymentRoute.get("/booking/:bookingId", paymentController.getPaymentByBookingId);

export default paymentRoute;
