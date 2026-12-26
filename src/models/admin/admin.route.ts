import express from "express";
import adminController from "./admin.controller.js";
import {
  requireJwt,
  requireJwtRole,
} from "../../middleware/auth.middleware.js";

const adminRoute = express.Router();

// Every admin route requires a valid JWT (401) with the admin role (403).
adminRoute.use(requireJwt, requireJwtRole("admin"));

adminRoute.get("/verifications", adminController.getVerifications);
adminRoute.patch("/verifications", adminController.patchVerification);
adminRoute.get("/overview", adminController.getOverview);
adminRoute.get("/users", adminController.getUsers);
adminRoute.patch("/users/:id/status", adminController.patchUserStatus);
adminRoute.patch("/users/:id/role", adminController.patchUserRole);
adminRoute.get("/transactions", adminController.getTransactions);

export default adminRoute;
