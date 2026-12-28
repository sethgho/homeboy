import { z } from "zod";

/** What the service says after each build. */
export const News = z.object({ turn: z.number(), ok: z.boolean(), ms: z.number(), text: z.string() });
export type News = z.infer<typeof News>;
