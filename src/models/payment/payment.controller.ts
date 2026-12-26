import type { Response } from "express";
import type { AuthenticatedRequest } from "../../middleware/auth.middleware.js";
import paymentService from "./payment.service.js";

const getMyPayments = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const patientId = req.user?.id;
    if (!patientId) {
      res.status(401).json({ success: false, message: "Authentication required." });
      return;
    }
    const payments = await paymentService.getPatientPayments(String(patientId));
    res.status(200).json({ success: true, data: payments });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch payments.";
    res.status(500).json({ success: false, message });
  }
};

const getPaymentByBookingId = async (
  req: AuthenticatedRequest,
  res: Response
): Promise<void> => {
  try {
    const payment = await paymentService.getPaymentByBookingId(
      req.params.bookingId as string
    );
    if (!payment) {
      res.status(404).json({ success: false, message: "Payment not found." });
      return;
    }
    if (req.user?.id && payment.patientId !== req.user.id) {
      res
        .status(403)
        .json({ success: false, message: "You are not authorized to view this payment." });
      return;
    }
    res.status(200).json({ success: true, data: payment });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch payment.";
    res.status(500).json({ success: false, message });
  }
};

export default {
  getMyPayments,
  getPaymentByBookingId,
};
