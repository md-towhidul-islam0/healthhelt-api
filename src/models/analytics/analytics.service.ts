import { trainDatabase } from "../../config/db.js";

interface RevenueRow {
  totalRevenue: number;
  totalPayments: number;
}

interface AppointmentTotalsRow {
  totalAppointments: number;
}

interface MonthlyAppointmentRow {
  month: string;
  year: number;
  monthNumber: number;
  appointments: number;
}

interface DoctorRatingRow {
  doctorId: string;
  doctorName: string;
  averageRating: number;
  totalReviews: number;
}

export interface OperatorAnalytics {
  totalRevenue: number;
  totalPaidPayments: number;
  totalAppointments: number;
  monthlyAppointments: MonthlyAppointmentRow[];
  averageRatingsPerDoctor: DoctorRatingRow[];
  generatedAt: string;
}

export async function getOperatorAnalytics(): Promise<OperatorAnalytics> {
  const paymentCol = trainDatabase.collection("payment");
  const bookingCol = trainDatabase.collection("booking");
  const reviewCol = trainDatabase.collection("reviews");

  const [revenueRows, appointmentTotalsRows, monthlyRows, ratingRows] =
    await Promise.all([
      // Total paid revenue: $match -> $group -> $project
      paymentCol
        .aggregate<RevenueRow>([
          { $match: { paymentStatus: "paid" } },
          {
            $group: {
              _id: null,
              totalRevenue: { $sum: { $ifNull: ["$amount", 0] } },
              totalPayments: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              totalRevenue: 1,
              totalPayments: 1,
            },
          },
        ])
        .toArray(),

      // Total non-cancelled, non-expired appointments: $match -> $group -> $project
      bookingCol
        .aggregate<AppointmentTotalsRow>([
          {
            $match: {
              bookingStatus: { $nin: ["cancelled", "expired"] },
            },
          },
          {
            $group: {
              _id: null,
              totalAppointments: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              totalAppointments: 1,
            },
          },
        ])
        .toArray(),

      // Monthly appointment volume: $match -> $group -> $project
      bookingCol
        .aggregate<MonthlyAppointmentRow>([
          {
            $match: {
              bookingStatus: { $nin: ["cancelled", "expired"] },
              appointmentDate: {
                $type: "string",
                $regex: /^\d{4}-\d{2}/,
              },
            },
          },
          {
            $group: {
              _id: { $substrCP: ["$appointmentDate", 0, 7] },
              appointments: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              month: "$_id",
              year: { $toInt: { $substrCP: ["$_id", 0, 4] } },
              monthNumber: { $toInt: { $substrCP: ["$_id", 5, 2] } },
              appointments: 1,
            },
          },
          { $sort: { month: 1 } },
        ])
        .toArray(),

      // Average patient rating per doctor: $match -> $group -> $project
      reviewCol
        .aggregate<DoctorRatingRow>([
          {
            $match: {
              doctorId: { $exists: true, $ne: null },
              rating: { $type: "number" },
            },
          },
          {
            $group: {
              _id: "$doctorId",
              averageRating: { $avg: "$rating" },
              totalReviews: { $sum: 1 },
            },
          },
          {
            $lookup: {
              from: "doctor",
              let: { doctorId: { $toString: "$_id" } },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $or: [
                        { $eq: [{ $toString: "$_id" }, "$$doctorId"] },
                        { $eq: ["$userId", "$$doctorId"] },
                        { $eq: ["$slug", "$$doctorId"] },
                      ],
                    },
                  },
                },
                { $project: { name: 1 } },
                { $limit: 1 },
              ],
              as: "doctorProfile",
            },
          },
          {
            $lookup: {
              from: "doctors",
              let: { doctorId: { $toString: "$_id" } },
              pipeline: [
                {
                  $match: {
                    $expr: {
                      $or: [
                        { $eq: [{ $toString: "$_id" }, "$$doctorId"] },
                        { $eq: ["$slug", "$$doctorId"] },
                      ],
                    },
                  },
                },
                { $project: { name: 1 } },
                { $limit: 1 },
              ],
              as: "seededDoctorProfile",
            },
          },
          {
            $project: {
              _id: 0,
              doctorId: { $toString: "$_id" },
              doctorName: {
                $ifNull: [
                  { $arrayElemAt: ["$doctorProfile.name", 0] },
                  {
                    $ifNull: [
                      { $arrayElemAt: ["$seededDoctorProfile.name", 0] },
                      "Unknown Doctor",
                    ],
                  },
                ],
              },
              averageRating: { $round: ["$averageRating", 2] },
              totalReviews: 1,
            },
          },
          { $sort: { averageRating: -1, totalReviews: -1 } },
        ])
        .toArray(),
    ]);

  const revenue = revenueRows[0];
  const totals = appointmentTotalsRows[0];

  return {
    totalRevenue: revenue?.totalRevenue ?? 0,
    totalPaidPayments: revenue?.totalPayments ?? 0,
    totalAppointments: totals?.totalAppointments ?? 0,
    monthlyAppointments: monthlyRows,
    averageRatingsPerDoctor: ratingRows,
    generatedAt: new Date().toISOString(),
  };
}
