import { z } from "zod";

/**
 * End-user identity, as seen by the runtime.
 *
 * Two modes are supported:
 * 1. Anonymous (default) — the runtime generates a random visitor id scoped to
 *    the project/environment and persists it locally. No email, IP, or other
 *    personal data is collected automatically.
 * 2. Identified (opt-in) — the customer calls `identify(externalId, traits?)`.
 *    The external id is stored as an opaque string, scoped to the environment.
 *
 * `resetIdentity()` is called on logout or account switch. It rotates the
 * anonymous id and detaches the external id and traits, so the same browser is
 * treated as a new visitor. It never deletes published flows or analytics
 * history.
 */

export const identityTraitValueSchema = z.union([
  z.string().max(500),
  z.number(),
  z.boolean(),
]);
export type IdentityTraitValue = z.infer<typeof identityTraitValueSchema>;

export const identityTraitsSchema = z
  .record(z.string().min(1).max(64), identityTraitValueSchema)
  .refine((traits) => Object.keys(traits).length <= 30, {
    message: "Keep identity traits to 30 keys or fewer.",
  });
export type IdentityTraits = z.infer<typeof identityTraitsSchema>;

export const endUserIdentitySchema = z.object({
  /** Stable per browser, per environment. Not derived from any personal data. */
  anonymousId: z.string().min(16).max(128),
  /** The customer's own user id. Opaque; never parsed or assumed unique. */
  externalId: z.string().min(1).max(200).nullable(),
  traits: identityTraitsSchema.nullable(),
  identifiedAt: z.iso.datetime().nullable(),
});
export type EndUserIdentity = z.infer<typeof endUserIdentitySchema>;

/** Argument for the optional `identify()` SDK method. */
export const identifyInputSchema = z.object({
  externalId: z.string().min(1).max(200),
  traits: identityTraitsSchema.optional(),
});
export type IdentifyInput = z.infer<typeof identifyInputSchema>;

/** Argument for `resetIdentity()`. Reset is always a full detach. */
export const resetIdentityInputSchema = z.object({
  /** Rotate the anonymous id instead of keeping the old one. */
  rotateAnonymousId: z.boolean().default(true),
  /** Drop traits along with the external id. */
  clearTraits: z.boolean().default(true),
});
export type ResetIdentityInput = z.infer<typeof resetIdentityInputSchema>;
