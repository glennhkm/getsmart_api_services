import { Notification, NotificationType, User } from "../models";
import { sendNotificationEmail } from "../utils/email";
import { buildPagination } from "../utils/helpers";
import {
  DispatchNotificationInput,
  PaginatedNotificationsResult,
} from "../types/notification.types";
import {
  logInAppSuccess,
  logInAppFailure,
  logEmailSuccess,
  logEmailFailure,
  logEmailSkipped,
} from "../utils/notificationLogger";

class NotificationService {

  public dispatch = async (input: DispatchNotificationInput): Promise<void> => {
    const [notifType] = await NotificationType.findOrCreate({
      where: { type: input.type },
      defaults: { type: input.type, titleTemplate: null, descriptionTemplate: null },
    });

    try {
      await Notification.create({
        userId: input.userId,
        notificationTypeId: notifType.id,
        title: input.title,
        description: input.description,
        url: input.url ?? null,
        isRead: false,
      });
      logInAppSuccess(input.userId, input.type);
    } catch (err) {
      logInAppFailure(input.userId, input.type, err);
      throw err;
    }
    
    if (input.sendEmail) {
      User.findByPk(input.userId, { attributes: ["email"] })
        .then((user) => {
          if (!user) {
            logEmailSkipped(input.userId, input.type);
            return;
          }
          return sendNotificationEmail(
            user.email,
            input.title,
            input.description,
            input.url,
          ).then(() => {
            logEmailSuccess(input.userId, input.type, user.email);
          }).catch((err) => {
            logEmailFailure(input.userId, input.type, user.email, err);
          });
        })
        .catch((err) => {
          logEmailFailure(input.userId, input.type, "(unknown)", err);
        });
    }
  };

  public dispatchBulk = async (
    inputs: DispatchNotificationInput[],
  ): Promise<void> => {
    await Promise.all(inputs.map((input) => this.dispatch(input)));
  };

  public getMyNotifications = async (
    userId: string,
    page: number,
    limit: number,
    isRead?: boolean,
  ): Promise<PaginatedNotificationsResult> => {
    const offset = (page - 1) * limit;

    const where: any = { userId };
    if (isRead !== undefined) where.isRead = isRead;

    const { rows: notifications, count } = await Notification.findAndCountAll({
      where,
      include: [
        {
          model: NotificationType,
          as: "notificationType",
          attributes: ["type"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit,
      offset,
      distinct: true,
    });

    const unreadCount = await Notification.count({ where: { userId, isRead: false } });

    return {
      notifications,
      unreadCount,
      pagination: buildPagination(page, limit, count),
    };
  };

  public markAsRead = async (id: string, userId: string): Promise<void> => {
    const notification = await Notification.findOne({ where: { id, userId } });
    if (!notification) {
      throw { status: 404, message: "Notifikasi tidak ditemukan" };
    }
    if (notification.isRead) return; // idempotent
    await notification.update({ isRead: true });
  };

  public markAllAsRead = async (userId: string): Promise<void> => {
    await Notification.update(
      { isRead: true },
      { where: { userId, isRead: false } },
    );
  };

  public deleteNotification = async (id: string, userId: string): Promise<void> => {
    const notification = await Notification.findOne({ where: { id, userId } });
    if (!notification) {
      throw { status: 404, message: "Notifikasi tidak ditemukan" };
    }
    await notification.destroy();
  };

  public deleteAllNotifications = async (userId: string): Promise<void> => {
    await Notification.destroy({ where: { userId } });
  };

  public getUnreadCount = async (userId: string): Promise<number> => {
    return await Notification.count({ where: { userId, isRead: false } });
  };
}

export default new NotificationService();

