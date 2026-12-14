import { z } from "zod";

/**
 * Who is calling a service: the signed-in person, resolved from a verified Better Auth session. Services take it as
 * their first argument and scope every read and write to `userId`; nothing else in a request decides ownership.
 */
export const callerSchema = z.object({
  kind: z.literal("user"),
  userId: z.string().min(1),
  email: z.email(),
  name: z.string(),
});
export type Caller = z.infer<typeof callerSchema>;
