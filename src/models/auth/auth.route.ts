import { Router } from "express";
import { requireJwt } from "../../middleware/auth.middleware.js";
import authController from "./auth.controller.js";

const authRoute = Router();

authRoute.post("/token", authController.issueToken);
authRoute.post("/login", authController.login);
authRoute.get("/me", requireJwt, authController.me);

export default authRoute;
