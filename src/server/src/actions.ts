// Actions for 外出纪念照: an outing-photo album where Muse appears in the
// picture. The client composites the polaroid (photo + Muse companion +
// handwritten caption) on canvas and uploads the finished image; the server
// stores it in ctx.blobs with its place / mood / caption story. Two model
// helpers: suggestCaption (inference) and generateIllustration
// (inference vision description + generate_media) for a drawn version.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const photoShape = z.object({
  id: z.number(),
  url: z.string(),
  kind: z.enum(["photo", "illustration"]),
  place: z.string(),
  mood: z.string(),
  caption: z.string(),
  note: z.string(),
  pose: z.string(),
  takenAt: z.string(),
  createdAt: z.string(),
});

const storyFields = {
  place: z.string().trim().min(1, "先写下地点吧").max(60),
  mood: z.string().trim().min(1, "选一个心情吧").max(20),
  caption: z.string().trim().max(60).default(""),
  note: z.string().trim().max(500).default(""),
  takenAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "日期格式不对"),
};

async function toPhoto(ctx: Ctx, row: typeof schema.photos.$inferSelect) {
  return {
    id: row.id,
    url: await ctx.blobs.getUrl(row.blobKey),
    kind: row.kind,
    place: row.place,
    mood: row.mood,
    caption: row.caption,
    note: row.note,
    pose: row.pose,
    takenAt: row.takenAt,
    createdAt: row.createdAt.toISOString(),
  };
}

export const Actions = {
  listPhotos: defineAction({
    description: "Lists every saved outing souvenir, newest outing first.",
    request: z.object({}),
    response: z.object({ photos: z.array(photoShape) }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.photos)
        .orderBy(desc(schema.photos.takenAt), desc(schema.photos.id));
      return { photos: await Promise.all(rows.map((row) => toPhoto(ctx, row))) };
    },
  }),

  savePhoto: defineAction({
    description:
      "Saves a finished polaroid composite (base64 JPEG from the client canvas) with its place, mood, caption and date.",
    request: z.object({
      dataBase64: z.string().min(1),
      pose: z.string().max(20).default("wave"),
      ...storyFields,
    }),
    response: z.object({ photo: photoShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const bytes = Buffer.from(args.dataBase64, "base64");
      if (bytes.length === 0 || bytes.length > 12 * 1024 * 1024) {
        throw new Error("这张照片太大了，换一张小一点的试试");
      }
      const key = `photos/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.jpg`;
      await ctx.blobs.put(key, bytes, { contentType: "image/jpeg" });
      const [row] = await db
        .insert(schema.photos)
        .values({
          blobKey: key,
          kind: "photo",
          place: args.place,
          mood: args.mood,
          caption: args.caption,
          note: args.note,
          pose: args.pose,
          takenAt: args.takenAt,
        })
        .returning();
      if (!row) throw new Error("保存失败，再试一次");
      ctx.invalidateQueries();
      return { photo: await toPhoto(ctx, row) };
    },
  }),

  updatePhoto: defineAction({
    description: "Edits the place, mood, caption, note or date written on a saved souvenir.",
    request: z.object({ id: z.number().int().positive(), ...storyFields }),
    response: z.object({ photo: photoShape }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .update(schema.photos)
        .set({
          place: args.place,
          mood: args.mood,
          caption: args.caption,
          note: args.note,
          takenAt: args.takenAt,
        })
        .where(eq(schema.photos.id, args.id))
        .returning();
      if (!row) throw new Error("这张纪念照不见了");
      ctx.invalidateQueries();
      return { photo: await toPhoto(ctx, row) };
    },
  }),

  deletePhoto: defineAction({
    description: "Deletes a saved souvenir and its image for good.",
    request: z.object({ id: z.number().int().positive() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.photos)
        .where(eq(schema.photos.id, args.id));
      if (row) {
        await db.delete(schema.photos).where(eq(schema.photos.id, args.id));
        await ctx.blobs.delete(row.blobKey).catch(() => undefined);
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  suggestCaption: defineAction({
    description:
      "Asks Muse for one short handwritten-style caption for the polaroid, from the place, mood and note.",
    request: z.object({
      place: z.string().trim().min(1, "先写下地点，Muse 才好题字").max(60),
      mood: z.string().trim().max(20).default(""),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ caption: z.string() }),
    async handler(ctx, args) {
      const parts = [
        `地点：${args.place}`,
        args.mood ? `心情：${args.mood}` : "",
        args.note ? `备注：${args.note}` : "",
      ]
        .filter(Boolean)
        .join("；");
      const result = await ctx.inference.complete(
        `你是一个叫 Muse 的小伙伴，陪用户出门玩。给这张外出纪念照写一句题在拍立得白边上的手写短句：${parts}。要求：像朋友随手写的话，温暖俏皮，14 个汉字以内，可以带一个标点，不要引号，不要解释。`,
        { schema: z.object({ caption: z.string().max(40) }) },
      );
      return { caption: result.caption.trim() };
    },
  }),

  generateIllustration: defineAction({
    description:
      "Generates a drawn illustration version of the outing (Muse companion in the scene) from place and mood, optionally looking at the user's photo first, and saves it to the album.",
    request: z.object({
      pose: z.string().max(20).default("wave"),
      photo: z
        .object({ dataBase64: z.string().min(1), mimeType: z.string() })
        .optional(),
      ...storyFields,
    }),
    response: z.object({
      photo: photoShape.nullable(),
      error: z.string().nullable(),
    }),
    async handler(ctx, args) {
      let scene = `在${args.place}，心情${args.mood}`;
      if (args.photo && (args.photo.mimeType === "image/jpeg" || args.photo.mimeType === "image/png")) {
        try {
          const described = await ctx.inference.complete(
            "用一句话描述这张外出照片的场景：有什么景色、天气、光线、画面里主要的东西。只描述场景，不猜地点名，不提人物身份，40 字以内。",
            {
              schema: z.object({ scene: z.string().max(120) }),
              images: [
                {
                  dataBase64: args.photo.dataBase64,
                  mimeType: args.photo.mimeType,
                  caption: "用户外出拍的照片",
                },
              ],
            },
          );
          if (described.scene.trim()) scene = described.scene.trim();
        } catch {
          // Fall back to place + mood; the illustration can still be drawn.
        }
      }
      const poseHint: Record<string, string> = {
        wave: "waving hello with one tiny arm",
        camera: "holding a small film camera up to take a photo",
        umbrella: "holding a coral umbrella",
        icecream: "holding an ice cream cone",
        map: "holding an open paper map",
        heart: "making a heart shape with its tiny arms above its head",
      };
      const prompt = [
        "Flat gouache travel illustration, warm and playful, soft paper texture, no text, no words, no letters.",
        `Scene: ${scene}. Place: ${args.place}. Mood: ${args.mood}.`,
        "In the foreground stands Muse, a small round cream-colored blob companion character with big dark eyes, rosy cheeks, a coral-red scarf, a tiny gold star on a spring antenna on its head, and tiny feet,",
        `${poseHint[args.pose] ?? poseHint.wave}, looking at the viewer, clearly part of the scene like a travel buddy in a souvenir photo.`,
        "Deep teal and warm amber palette with coral accents, golden-hour light, generous sky.",
      ].join(" ");
      try {
        const media = await ctx.tool.generate_media(prompt, { orientation: "landscape" });
        const db = ctx.db<typeof schema>();
        const [row] = await db
          .insert(schema.photos)
          .values({
            blobKey: media.blobKey,
            kind: "illustration",
            place: args.place,
            mood: args.mood,
            caption: args.caption,
            note: args.note,
            pose: args.pose,
            takenAt: args.takenAt,
          })
          .returning();
        if (!row) return { photo: null, error: "画好了但没存上，再试一次" };
        ctx.invalidateQueries();
        return { photo: await toPhoto(ctx, row), error: null };
      } catch {
        return { photo: null, error: "这次没画出来，等一会儿再试试" };
      }
    },
  }),
} satisfies ActionsModule;
