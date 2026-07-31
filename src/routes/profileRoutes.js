const express = require("express");
const router = express.Router();
const { verifyToken } = require("../middleware/verifyToken");
const { requireAdmin } = require("../middleware/requireAdmin");
const {
  createProfile,
  getMyProfile,
  getPublicProfile,
  updateMyProfile,
  deleteMyProfile,
  getAdminProfile,
  updateAdminProfile,
  deleteAdminProfile,
  checkUsernameAvailability,
} = require("../controllers/profileController");

router.post("/", verifyToken, createProfile);
router.get("/me", verifyToken, getMyProfile);
router.patch("/me", verifyToken, updateMyProfile);
router.delete("/me", verifyToken, deleteMyProfile);

router.get("/check-username/:username", verifyToken, checkUsernameAvailability);

router.get("/admin/:userId", verifyToken, requireAdmin, getAdminProfile);
router.patch("/admin/:userId", verifyToken, requireAdmin, updateAdminProfile);
router.delete("/admin/:userId", verifyToken, requireAdmin, deleteAdminProfile);

router.get("/:userId", verifyToken, getPublicProfile);

module.exports = router;
