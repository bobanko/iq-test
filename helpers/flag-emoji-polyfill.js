// Country flag emoji polyfill.
// Windows (Chrome/Edge) has no flag glyphs in Segoe UI Emoji, so 🇺🇦 renders as "UA" letters.
// If the browser supports color emoji but not flags, load a flags-only font (via unicode-range),
// so every other character keeps using the regular fonts. Mac/iOS/Android keep native flags.
//
// Vendored from https://github.com/talkjs/country-flag-emoji-polyfill (MIT, (c) 2022 TalkJS).
// Font "Twemoji Country Flags": Twemoji art (c) Twitter, CC-BY-4.0 https://github.com/twitter/twemoji
//
// Usage: add "Twemoji Country Flags" first in font-family where flags are shown (see styles/fonts.css).

export const FLAG_FONT_NAME = "Twemoji Country Flags";

// tune by eye: 👾 next to a Twemoji flag should look the same height
const SPACE_FLAG_SIZE_ADJUST = "80%";

const FLAG_FONT_URL =new URL("../fonts/TwemojiCountryFlags.woff2", import.meta.url).href;

const EMOJI_FONT_STACK =
  '"Twemoji Mozilla","Apple Color Emoji","Segoe UI Emoji","Segoe UI Symbol","Noto Color Emoji","EmojiOne Color","Android Emoji",sans-serif';

function createContext() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.textBaseline = "top";
  ctx.font = `100px ${EMOJI_FONT_STACK}`;
  ctx.scale(0.01, 0.01);

  return ctx;
}

function getPixel(ctx, text, color) {
  ctx.clearRect(0, 0, 100, 100);
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0);

  return ctx.getImageData(0, 0, 1, 1).data.join(",");
}

// color emoji ignore fillStyle, so the pixel is the same for white and black
function isColorEmojiSupported(emoji) {
  const ctx = createContext();
  const white = getPixel(ctx, emoji, "#fff");
  const black = getPixel(ctx, emoji, "#000");

  return black === white && !black.startsWith("0,0,0,");
}

export function polyfillCountryFlagEmojis() {
  if (typeof window === "undefined") return false;
  if (!isColorEmojiSupported("😊") || isColorEmojiSupported("🇨🇭")) return false;

  const $style = document.createElement("style");
  $style.textContent = `@font-face {
    font-family: "${FLAG_FONT_NAME}";
    unicode-range: U+1F1E6-1F1FF, U+1F3F4, U+E0062-E0063, U+E0065, U+E0067,
      U+E006C, U+E006E, U+E0073-E0074, U+E0077, U+E007F;
    src: url("${FLAG_FONT_URL}") format("woff2");
    font-display: swap;
  }
  /* 👾 is the "no country" flag (countries.mapping.js, "__"); it isn't in the flags font,
     so pull it from the system emoji font, scaled to match the Twemoji flags */
  @font-face {
    font-family: "${FLAG_FONT_NAME}";
    unicode-range: U+1F47E;
    src: local("Segoe UI Emoji"), local("SegoeUIEmoji");
    size-adjust: ${SPACE_FLAG_SIZE_ADJUST};
  }`;
  document.head.appendChild($style);

  return true;
}
