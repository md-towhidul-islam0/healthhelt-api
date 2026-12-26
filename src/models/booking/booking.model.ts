import { ObjectId } from "mongodb";
import { trainDatabase } from "../../config/db.js";

export type PaymentStatus = "unpaid" | "paid";
export type BookingStatus = "pending" | "confirmed" | "expired" | "cancelled";
export type PaymentMethod = "stripe" | "sslcommerz";
export type ConsultationType = "in_person" | "online";

export interface BookingDocument {
  _id?: ObjectId;
  bookingReference: string;

  // Patient Information
  patientId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string;

  // Doctor Information
  doctorId: string;
  doctorName: string;
  specialty: string;

  // Schedule Information
  scheduleId: string;
  clinicName: string;
  chamberAddress: string;
  consultationType: ConsultationType;
  appointmentDate: string; // YYYY-MM-DD
  weekday: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  visitDuration: number; // minutes

  // Booking & Payment Information
  consultationFee: number;
  currency: "BDT";
  paymentStatus: PaymentStatus;
  bookingStatus: BookingStatus;
  paymentMethod: PaymentMethod;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  createdAt: Date;
  updatedAt?: Date;
  expiresAt: Date;
  paidAt?: Date;
}

export const bookingCollection =
  trainDatabase.collection<BookingDocument>("booking");

export async function ensureBookingIndexes(): Promise<void> {
  await bookingCollection.createIndex(
    { bookingReference: 1 },
    { unique: true }
  );
  await bookingCollection.createIndex({ patientId: 1, createdAt: -1 });
  await bookingCollection.createIndex({ scheduleId: 1, appointmentDate: 1 });
  await bookingCollection.createIndex({ stripeSessionId: 1 }, { sparse: true });
  await bookingCollection.createIndex(
    { doctorId: 1, appointmentDate: 1, startTime: 1 },
    { name: "doctor_slot_lookup" }
  );

  // Hard guarantee against double-booking the same doctor/date/time.
  // Only confirmed bookings participate so unpaid holds can still expire or
  // compete until one of them is confirmed.
  try {
    await bookingCollection.createIndex(
      { doctorId: 1, appointmentDate: 1, startTime: 1 },
      {
        name: "unique_confirmed_doctor_slot",
        unique: true,
        partialFilterExpression: { bookingStatus: "confirmed" },
      }
    );
  } catch (err) {
    console.warn(
      "Could not create unique_confirmed_doctor_slot index:",
      err instanceof Error ? err.message : err
    );
  }
}
