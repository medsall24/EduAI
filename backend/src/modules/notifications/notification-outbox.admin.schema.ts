import { z } from "zod";

export const notificationOutboxAdminParamsSchema = z.object({
  id: z.string().uuid(),
});

export const redriveNotificationOutboxSchema = z.object({
  confirm: z.literal(true),
}).strict();
