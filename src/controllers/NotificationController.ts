import { Request, Response } from "express";
import { sendSuccess, sendError } from "../utils/response";
import NotificationService from "../services/NotificationService";
import { parsePagination } from "../utils/helpers";

class NotificationController {
  public getMyNotifications = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const { page, limit } = parsePagination(req);
      const isReadParam = req.query.isRead as string | undefined;
      const isRead =
        isReadParam === "true" ? true : isReadParam === "false" ? false : undefined;

      const result = await NotificationService.getMyNotifications(userId, page, limit, isRead);
      sendSuccess(res, 200, "Daftar notifikasi berhasil didapatkan", result);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal mendapatkan notifikasi");
    }
  };

  public getUnreadCount = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const count = await NotificationService.getUnreadCount(userId);
      sendSuccess(res, 200, "Jumlah notifikasi belum dibaca berhasil didapatkan", { unreadCount: count });
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal mendapatkan jumlah notifikasi belum dibaca");
    }
  };

  public markAsRead = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const id = req.params.id as string;
      await NotificationService.markAsRead(id, userId);
      sendSuccess(res, 200, "Notifikasi berhasil ditandai sudah dibaca", null);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menandai notifikasi");
    }
  };

  public markAllAsRead = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;
      await NotificationService.markAllAsRead(userId);
      sendSuccess(res, 200, "Semua notifikasi berhasil ditandai sudah dibaca", null);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menandai semua notifikasi");
    }
  };

  public deleteNotification = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;
      const id = req.params.id as string;
      await NotificationService.deleteNotification(id, userId);
      sendSuccess(res, 200, "Notifikasi berhasil dihapus", null);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menghapus notifikasi");
    }
  };

  public deleteAllNotifications = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = req.user!.userId;
      await NotificationService.deleteAllNotifications(userId);
      sendSuccess(res, 200, "Semua notifikasi berhasil dihapus", null);
    } catch (error: any) {
      sendError(res, error.status || 500, error.message || "Gagal menghapus semua notifikasi");
    }
  };
}

export default new NotificationController();
