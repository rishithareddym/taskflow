const express = require("express");
const Activity = require("../models/Activity");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

const router = express.Router();
router.use(requireAuth);

// GET /api/activity?workspace=<id>
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { workspace } = req.query;
    const filter = workspace ? { workspace } : {};
    const activity = await Activity.find(filter)
      .populate("actor", "name initials color")
      .sort("-createdAt")
      .limit(100);
    res.json({ activity });
  })
);

module.exports = router;
