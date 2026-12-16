import { z } from "zod";
import { imageSchema } from "./validation";
import { homeSectionIds, trustIcons } from "../lib/store-types";
const text = (max: number) => z.string().trim().max(max);
export const localLink = text(300).regex(
  /^\/(?!\/)[^\s\\]*$/,
  "Use an internal link such as /?category=women#catalog",
);
const socialUrl = z
  .union([z.literal(""), z.url({ protocol: /^https$/ }).max(300)])
  .default("");
export const settingsSchema = z.object({
  storeName: text(80).min(1),
  tagline: text(60).default(""),
  announcement: text(250),
  heroTitle: text(150).min(1),
  heroSubtitle: text(500),
  heroEyebrow: text(100),
  // Empty = no fallback hero; the hero then shows only scheduled banners.
  heroImage: z.union([z.literal(""), imageSchema]),
  heroButtonLabel: text(50),
  heroLink: localLink,
  catalogTitle: text(120).min(1),
  catalogSubtitle: text(120),
  topTenTitle: text(120).min(1),
  showTopTen: z.boolean(),
  showStory: z.boolean(),
  storyTitle: text(200),
  storyText: text(2000),
  footerText: text(500),
  contactEmail: z.union([z.literal(""), z.email()]),
  contactPhone: text(40),
  seoTitle: text(70).min(1),
  seoDescription: text(170).min(1),
  returnPolicy: text(5000),
  exchangePolicy: text(5000),
  shippingInfo: text(3000),
  warrantyInfo: text(3000),
  legalName: text(150).default(""),
  businessAddress: text(500).default(""),
  grievanceOfficer: text(200).default(""),
  aboutPage: text(20000).default(""),
  termsPage: text(20000).default(""),
  privacyPage: text(20000).default(""),
  refundPage: text(20000).default(""),
  shippingPage: text(20000).default(""),
  shippingFee: z.number().min(0).max(100000).default(79),
  freeShippingAbove: z.number().min(0).max(10000000).default(999),
  codEnabled: z.boolean().default(true),
  codFee: z.number().min(0).max(100000).default(0),
  codMaxOrder: z.number().min(0).max(10000000).default(10000),
  announcements: z.array(text(160).min(1)).max(6).default([]),
  homeSections: z
    .array(z.object({ id: z.enum(homeSectionIds), visible: z.boolean() }))
    .max(homeSectionIds.length)
    .refine(
      (list) => new Set(list.map((s) => s.id)).size === list.length,
      "Each section once",
    )
    .default(homeSectionIds.map((id) => ({ id, visible: true }))),
  trustItems: z
    .array(
      z.object({
        icon: z.enum(trustIcons),
        title: text(60).min(1),
        text: text(80),
      }),
    )
    .max(6)
    .default([]),
  instagramUrl: socialUrl,
  facebookUrl: socialUrl,
  youtubeUrl: socialUrl,
  pinterestUrl: socialUrl,
  linkedinUrl: socialUrl,
  xUrl: socialUrl,
  whatsappNumber: z
    .union([
      z.literal(""),
      z.string().regex(/^\+?\d{10,15}$/, "Digits only, e.g. 917004023078"),
    ])
    .default(""),
  newsletterTitle: text(80).default(""),
  newsletterText: text(200).default(""),
});
export const categorySchema = z.object({
  slug: text(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  label: text(80).min(1),
  image: z.union([z.literal(""), imageSchema]),
  subCategories: z.array(text(80).min(1)).max(50),
  position: z.number().int().min(0).max(1000),
  active: z.boolean(),
  // Short code used in new SKUs (WRK-KUR-0001-M). Empty = from the slug.
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{0,4}$/, "Use up to 4 letters or digits")
    .default(""),
});
export const bannerSchema = z
  .object({
    title: text(150).min(1),
    subtitle: text(500),
    eyebrow: text(100),
    image: imageSchema,
    mobileImage: z.union([z.literal(""), imageSchema]),
    buttonLabel: text(50),
    link: localLink,
    destination: z.enum(["link", "collection"]).default("link"),
    productIds: z.array(text(100).min(1)).max(100).default([]),
    slot: z.enum(["hero", "promo"]),
    layout: z.enum(["left", "center", "right"]).default("left"),
    tone: z.enum(["light", "dark"]).default("light"),
    position: z.number().int().min(0).max(1000),
    active: z.boolean(),
    startsAt: z.iso.datetime().nullable(),
    endsAt: z.iso.datetime().nullable(),
  })
  .refine((b) => !b.startsAt || !b.endsAt || b.startsAt < b.endsAt, {
    message: "End date must be after start date",
    path: ["endsAt"],
  })
  .refine((b) => b.destination !== "collection" || b.productIds.length > 0, {
    message: "Select at least one product for this collection.",
    path: ["productIds"],
  });
export const merchSchema = z.object({
  topTenRank: z.number().int().min(1).max(10).nullable(),
  displayOrder: z.number().int().min(0).max(100000),
  searchPriority: z.number().int().min(0).max(1000),
  searchKeywords: z.array(text(80).min(1)).max(50),
  featured: z.boolean(),
});
export const memberSchema = z.object({
  name: text(80).min(1),
  email: z.email().transform((v) => v.toLowerCase()),
  role: z.enum(["admin", "support", "inventory"]),
  active: z.boolean(),
  password: z.union([z.literal(""), z.string().min(8).max(200)]).optional(),
});
export const ticketSchema = z.object({
  customer: text(120).min(1),
  email: z.email(),
  subject: text(200).min(1),
  message: text(10000).min(1),
  priority: z.enum(["low", "medium", "high"]),
  status: z.enum(["open", "pending", "resolved"]),
  assigneeId: z.string().nullable(),
});
export const replySchema = z.object({ text: text(10000).min(1) });
export const saleSchema = z.object({
  orderRef: text(100).min(1),
  customerEmail: z.email().transform((v) => v.toLowerCase()),
  region: text(100).min(1),
  amount: z.number().nonnegative().max(10000000),
  status: z.enum(["completed", "returned", "replaced", "cancelled"]),
  soldAt: z.iso.datetime(),
});
export const orderUpdateSchema = z.object({
  status: z
    .enum([
      "pending_payment",
      "confirmed",
      "packed",
      "shipped",
      "out_for_delivery",
      "delivered",
      "cancelled",
      "returned",
    ])
    .optional(),
  courier: text(80).optional(),
  trackingNumber: text(80).optional(),
  trackingUrl: z
    .union([z.literal(""), z.url({ protocol: /^https$/ }).max(500)])
    .optional(),
  note: text(1000).optional(),
  // Returns only: false records the pieces as damaged instead of restocking.
  restock: z.boolean().optional(),
});
export const orderPaymentSchema = z.object({
  status: z.enum(["paid", "refunded"]),
  note: text(1000).default(""),
});
export const orderNoteSchema = z.object({ text: text(2000).min(1) });
