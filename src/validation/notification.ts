import { z } from "zod";

export const getNotificationsSchema = z.object({
  query: z.object({
    page: z.string().regex(/^\d+$/, "Page harus berupa angka").optional().default("1"),
    limit: z.string().regex(/^\d+$/, "Limit harus berupa angka").optional().default("20"),
    isRead: z
      .enum(["true", "false"], { message: "isRead harus berupa 'true' atau 'false'" })
      .optional(),
  }),
});

export const notificationIdSchema = z.object({
  params: z.object({
    id: z.uuid("Notification ID harus berupa UUID yang valid"),
  }),
});

