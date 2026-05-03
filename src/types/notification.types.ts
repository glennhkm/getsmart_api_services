import { NotificationTypeEnum } from "./enums";
import { PaginationMeta } from "./pagination.types";

export interface DispatchNotificationInput {
  userId: string;
  type: NotificationTypeEnum;
  title: string;
  description: string;
  url?: string;
  sendEmail?: boolean;
}

export interface PaginatedNotificationsResult {
  notifications: any[];
  unreadCount: number;
  pagination: PaginationMeta;
}
