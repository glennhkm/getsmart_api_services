import express from "express";
import { validate } from "../middleware/validate";
import NotificationController from "../controllers/NotificationController";
import { getNotificationsSchema, notificationIdSchema } from "../validation/notification";
import { authenticate } from "../middleware/auth";

class NotificationRouter {
  public notificationRouter: express.Router;

  constructor() {
    this.notificationRouter = express.Router();
    this.routes();
  }

  private routes() {
    this.notificationRouter.get("/", authenticate, validate(getNotificationsSchema), NotificationController.getMyNotifications);
    this.notificationRouter.get("/unread-count", authenticate, NotificationController.getUnreadCount);
    this.notificationRouter.patch("/read-all", authenticate, NotificationController.markAllAsRead);
    this.notificationRouter.delete("/", authenticate, NotificationController.deleteAllNotifications);
    this.notificationRouter.patch("/:id/read", authenticate, validate(notificationIdSchema), NotificationController.markAsRead);
    this.notificationRouter.delete("/:id", authenticate, validate(notificationIdSchema), NotificationController.deleteNotification);
  }
}

export default new NotificationRouter().notificationRouter;
