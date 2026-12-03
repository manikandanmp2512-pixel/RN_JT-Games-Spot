const express = require("express");
const router = express.Router();
const auth = require("../middleware/auth");
const uploadProfile = require("../middleware/uploadProfile");
const userController = require("../controllers/userController");

router.post(
  "/uploadFiles",
  auth,
  uploadProfile.single("file"),
  userController.uploadProfilePhoto
);

module.exports = router;
