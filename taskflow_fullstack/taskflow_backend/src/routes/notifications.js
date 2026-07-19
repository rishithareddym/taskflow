const express = require("express");
const Notification = require("../models/Notification");
const { requireAuth } = require("../middleware/auth");
const { asyncHandler } = require("../middleware/errorHandler");

const router = express.Router();
router.use(requireAuth);

// GET /api/notifications
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const notifications = await Notification.find({ user: req.user._id }).sort("-createdAt");
    res.json({ notifications });
  })
);

// PUT /api/notifications/:id/read
router.put(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const notif = await Notification.findOneAndUpdate(
      { _id: req.params.id, user: req.user._id },
      { read: true },
      { new: true }
    );
    if (!notif) return res.status(404).json({ message: "Notification not found" });
    res.json({ notification: notif });
  })
);

// PUT /api/notifications/read-all
router.put(
  "/read-all",
  asyncHandler(async (req, res) => {
    await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
    res.json({ message: "All notifications marked as read" });
  })
);

// DELETE /api/notifications/:id
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    await Notification.deleteOne({ _id: req.params.id, user: req.user._id });
    res.json({ message: "Notification deleted" });
  })
);

module.exports = router;
