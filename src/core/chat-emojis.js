// These indexes are stored on matches. Add new entries at the end and keep existing IDs stable.
export const CHAT_EMOJIS = [
  ['👋', 'Wave'], ['😂', 'Laugh'], ['😮', 'Wow'], ['😤', 'Huff'], ['👏', 'Clap'], ['🔥', 'Fire'],
  ['👍', 'Thumbs up'], ['🎉', 'Celebrate'], ['😎', 'Cool'], ['🤔', 'Thinking'], ['❤️', 'Heart'],
  ['🤝', 'Handshake'], ['🙌', 'High five'], ['😅', 'Nervous laugh'], ['💯', 'One hundred'], ['👀', 'Eyes'],
];
export const DEFAULT_CHAT_EMOJI_IDS = Object.freeze([0, 1, 2, 3, 4, 5]);

const emojiPart = '[\\p{Extended_Pictographic}\\p{Emoji_Presentation}]\\uFE0F?\\p{Emoji_Modifier}?';
const emojiSequence = new RegExp(
  `^(?:[0-9#*]\\uFE0F?\\u20E3|\\p{Regional_Indicator}{2}|\\u{1F3F4}[\\u{E0020}-\\u{E007E}]+\\u{E007F}|${emojiPart}(?:\\u200D${emojiPart})*)$`, 'u',
);
const customId = /^c[0-9a-f]{1,6}(?:-[0-9a-f]{1,6})*$/;

export function customChatEmoji(value) {
  const emoji = typeof value === 'string' ? value.trim() : '';
  if (!emoji || emoji.length > 40 || !emojiSequence.test(emoji)) return null;
  const id = 'c' + Array.from(emoji, char => char.codePointAt(0).toString(16)).join('-');
  return id.length <= 160 ? { id, emoji } : null;
}

export function chatEmoji(id, catalog) {
  if (Number.isInteger(id)) return CHAT_EMOJIS[id];
  if (typeof id !== 'string' || id.length > 160 || !customId.test(id)) return undefined;
  const points = id.slice(1).split('-').map(part => parseInt(part, 16));
  if (points.some(point => point > 0x10ffff)) return undefined;
  const emoji = String.fromCodePoint(...points);
  if (customChatEmoji(emoji)?.id !== id || (catalog !== undefined && catalog?.[id] !== emoji)) return undefined;
  return [emoji, 'Reaction ' + emoji];
}

export function enabledChatEmojiIds(value, catalog) {
  const selected = CHAT_EMOJIS.flatMap((_, id) => value?.[`e${id}`] === true ? [id] : []);
  for (const [id, enabled] of Object.entries(value || {})) {
    if (enabled === true && chatEmoji(id, catalog)) selected.push(id);
  }
  return selected.length ? selected : DEFAULT_CHAT_EMOJI_IDS;
}
