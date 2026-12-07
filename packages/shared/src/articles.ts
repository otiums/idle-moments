import { z } from "zod";

// Articles: the stories, translated and published (SPEC section 7).

export const ARTICLE_TYPES = ["album", "song", "artist"] as const;
export const ARTICLE_STATUSES = ["draft", "scheduled", "published"] as const;

/** A BCP 47 tag: en, it, pt-BR. Articles are written in English first. */
export const LocaleSchema = z
  .string()
  .regex(/^[a-z]{2,3}(-[A-Z]{2})?$/, "a language tag such as en, it or pt-BR");

export const TranslationInputSchema = z.object({
  title: z.string().trim().min(1).max(300),
  /** Markdown. */
  body: z.string().max(100_000).default(""),
});

export const TranslationSchema = TranslationInputSchema.extend({
  locale: LocaleSchema,
  updatedAt: z.iso.datetime({ offset: true }),
  updatedBy: z.string(),
});

export const ArticleCreateSchema = z.object({
  type: z.enum(ARTICLE_TYPES),
  /** The album, song or artist the article is about, matching `type`. */
  subjectId: z.uuid(),
  translation: TranslationInputSchema.extend({ locale: LocaleSchema.default("en") }),
});

export const ArticleSchema = z.object({
  id: z.uuid(),
  type: z.enum(ARTICLE_TYPES),
  subjectId: z.uuid(),
  status: z.enum(ARTICLE_STATUSES),
  publishDate: z.iso.date().nullable(),
  translations: z.array(TranslationSchema),
  updatedAt: z.iso.datetime({ offset: true }),
  updatedBy: z.string(),
});

/** One row of the editor's list of articles. */
export const ArticleSummarySchema = ArticleSchema.omit({ translations: true }).extend({
  /** The English title, or the first one written. */
  title: z.string(),
  locales: z.array(LocaleSchema),
});

export type ArticleType = (typeof ARTICLE_TYPES)[number];
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];
export type TranslationInput = z.input<typeof TranslationInputSchema>;
export type Translation = z.infer<typeof TranslationSchema>;
export type ArticleCreate = z.input<typeof ArticleCreateSchema>;
export type Article = z.infer<typeof ArticleSchema>;
export type ArticleSummary = z.infer<typeof ArticleSummarySchema>;
