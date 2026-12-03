const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");

router.post("/register", authController.register);
router.post("/login", authController.login);

// OTP routes are retained only for forgot-password recovery.
router.post("/forgot-password", authController.sendForgotOtp);
router.post("/verify-forgot-otp", authController.verifyForgotOtp);
router.post("/reset-password", authController.resetPassword);

module.exports = router;
