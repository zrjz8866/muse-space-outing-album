import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// One saved outing souvenir: the finished polaroid composite (or AI
// illustration) lives in ctx.blobs; this row keeps its story.
export const photos = sqliteTable("photos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  blobKey: text("blob_key").notNull(),
  kind: text("kind", { enum: ["photo", "illustration"] })
    .notNull()
    .default("photo"),
  place: text("place").notNull(),
  mood: text("mood").notNull(),
  caption: text("caption").notNull().default(""),
  note: text("note").notNull().default(""),
  pose: text("pose").notNull().default("wave"),
  // The day of the outing, YYYY-MM-DD, as the user picked it.
  takenAt: text("taken_at").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
