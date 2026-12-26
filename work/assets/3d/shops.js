export const SHOPS = [
  { slug: "qonyr", name: "Қоңыр", wall: "#7a2c1b", sign: "#5c1d10", ink: "#f7dfb4", glow: 0xffa251, font: "500 116px Alegreya,serif" },
  { slug: "okto", name: "OKTO", wall: "#2a2c33", sign: "#111216", ink: "#ff6b1a", glow: 0xffb27a, font: "500 92px Unbounded,sans-serif" },
  { slug: "terrace", name: "Терраса 1200", wall: "#a89c88", sign: "#1d2420", ink: "#f4efe4", glow: 0xffc27a, font: "600 116px 'Cormorant Garamond',serif" },
  { slug: "dala", name: "DALA", wall: "#76866a", sign: "#e6eadf", ink: "#283020", glow: 0xffd9a0, font: "400 104px Spectral,serif" },
  { slug: "sabyr", name: "Сабыр", wall: "#17565c", sign: "#0c4046", ink: "#ffd2c2", glow: 0xffd6bd, font: "500 104px Onest,sans-serif" },
  { slug: "", name: "Ваше название", wall: "#4d5470", sign: "#ffd257", ink: "#12182a", glow: 0xffcf7a, font: "600 124px 'Fira Sans Extra Condensed',sans-serif" },
].map(s => ({ ...s, img: s.slug && `assets/shots/${s.slug}-w.webp` }));
