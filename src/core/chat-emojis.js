// These indexes are stored on matches. Add new entries at the end and keep existing IDs stable.
export const CHAT_EMOJIS = [
  ['👋', 'Wave'], ['😂', 'Laugh'], ['😮', 'Wow'], ['😤', 'Huff'], ['👏', 'Clap'], ['🔥', 'Fire'],
  ['👍', 'Thumbs up'], ['🎉', 'Celebrate'], ['😎', 'Cool'], ['🤔', 'Thinking'], ['❤️', 'Heart'],
  ['🤝', 'Handshake'], ['🙌', 'High five'], ['😅', 'Nervous laugh'], ['💯', 'One hundred'], ['👀', 'Eyes'],
];
export const DEFAULT_CHAT_EMOJI_IDS = Object.freeze([0, 1, 2, 3, 4, 5]);

export function enabledChatEmojiIds(value) {
  const selected = CHAT_EMOJIS.flatMap((_, id) => value?.[`e${id}`] === true ? [id] : []);
  return selected.length ? selected : DEFAULT_CHAT_EMOJI_IDS;
}
