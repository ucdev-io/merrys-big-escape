/*
 * 😀 Finding emoji in text: for ui/icons.js (which shows each one as a picture) and scripts/emoji.mjs (which fetches
 * the pictures). No page needed, so the script can use it too.
 */
const VS16 = String.fromCodePoint(0xfe0f), VS15 = String.fromCodePoint(0xfe0e);

/** A whole emoji (all of them in a text, with matchAll): a keycap, a flag, or a picture with its marks and skin tone,
 * and any more joined on to it with ZWJs (👩‍🌾). */
export const EMOJI_RE = /[#*0-9]️?⃣|[\u{1F1E6}-\u{1F1FF}]{2}|\p{Extended_Pictographic}[︎️]?[\u{1F3FB}-\u{1F3FF}]?(?:‍\p{Extended_Pictographic}️?[\u{1F3FB}-\u{1F3FF}]?)*/gu;

/** A quick look: could there be an emoji in this text at all? */
export const MAYBE_EMOJI = /\p{Extended_Pictographic}|⃣|[\u{1F1E6}-\u{1F1FF}]/u;

/** `e` without its "as a picture" marks (U+FE0F). */
export const bare = (e) => e.split(VS16).join('');

/** The name of an emoji's picture: its code points in hex, joined by dashes, without the U+FE0F marks (👩‍🌾 → '1f469-200d-1f33e'). */
export const emojiKey = (e) => [...bare(e)].map((c) => c.codePointAt(0).toString(16)).join('-');

/**
 * Is `e` meant to look like an emoji? Not when it's asked to be text (U+FE0E after it), nor a lone symbol that's
 * only an emoji when it's marked as one (▶ ↔ © ❄ with no U+FE0F after: the game writes those as plain text).
 */
export const looksEmoji = (e) => !e.includes(VS15) && (e.includes(VS16) || [...e].length > 1 || /^\p{Emoji_Presentation}/u.test(e));
