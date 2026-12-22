export type DialogueMood =
  | "normal"
  | "danger"
  | "clue"
  | "sorrow"
  | "hope"
  | "curse"
  | "whisper"
  | "warm";

/**
 * Storybook parchment palette (light background) & luminous dark-mode equivalents
 */
export const PARCHMENT_MOOD_COLORS: Record<
  DialogueMood,
  { text: string; badgeBg: string; badgeBorder: string }
> = {
  normal: {
    text: "#382E25",
    badgeBg: "rgba(56, 46, 37, 0.1)",
    badgeBorder: "rgba(56, 46, 37, 0.25)",
  },
  danger: {
    text: "#9E3030",
    badgeBg: "rgba(158, 48, 48, 0.14)",
    badgeBorder: "rgba(158, 48, 48, 0.35)",
  },
  clue: {
    text: "#A17B29",
    badgeBg: "rgba(161, 123, 41, 0.15)",
    badgeBorder: "rgba(161, 123, 41, 0.35)",
  },
  sorrow: {
    text: "#456C91",
    badgeBg: "rgba(69, 108, 145, 0.14)",
    badgeBorder: "rgba(69, 108, 145, 0.32)",
  },
  hope: {
    text: "#557342",
    badgeBg: "rgba(85, 115, 66, 0.14)",
    badgeBorder: "rgba(85, 115, 66, 0.32)",
  },
  curse: {
    text: "#76527E",
    badgeBg: "rgba(118, 82, 126, 0.14)",
    badgeBorder: "rgba(118, 82, 126, 0.32)",
  },
  whisper: {
    text: "#82786B",
    badgeBg: "rgba(130, 120, 107, 0.14)",
    badgeBorder: "rgba(130, 120, 107, 0.3)",
  },
  warm: {
    text: "#B16B38",
    badgeBg: "rgba(177, 107, 56, 0.15)",
    badgeBorder: "rgba(177, 107, 56, 0.34)",
  },
};

export const DARK_MOOD_CLASSES: Record<
  DialogueMood,
  { text: string; badge: string }
> = {
  normal: {
    text: "text-[#F3E7D3]",
    badge: "border-[#F3E7D3]/35 bg-[#F3E7D3]/10 text-[#F3E7D3]",
  },
  danger: {
    text: "text-[#FCA5A5] font-semibold",
    badge: "border-[#F87171]/55 bg-[#450a0a]/75 text-[#FCA5A5]",
  },
  clue: {
    text: "text-[#FDE68A]",
    badge: "border-[#F5C065]/50 bg-[#F5C065]/15 text-[#F5C065]",
  },
  sorrow: {
    text: "text-[#BAE6FD]",
    badge: "border-[#7DD3FC]/45 bg-[#0c4a6e]/55 text-[#BAE6FD]",
  },
  hope: {
    text: "text-[#BBF7D0]",
    badge: "border-[#4ADE80]/45 bg-[#14532d]/55 text-[#BBF7D0]",
  },
  curse: {
    text: "text-[#E9D5FF]",
    badge: "border-[#C084FC]/50 bg-[#3b0764]/60 text-[#E9D5FF]",
  },
  whisper: {
    text: "text-[#D6D3D1]/90 italic",
    badge: "border-[#A8A29E]/40 bg-[#A8A29E]/15 text-[#D6D3D1]",
  },
  warm: {
    text: "text-[#FED7AA]",
    badge: "border-[#FB923C]/45 bg-[#7c2d12]/50 text-[#FED7AA]",
  },
};

export function inferScrollMood(
  tone: "find" | "egg" | "hint" | "dark",
  title: string,
  text: string,
): DialogueMood {
  const combined = `${title} ${text}`;

  if (tone === "find" || tone === "hint") {
    if (/熱可可|暖|棉花糖|提燈|圍巾/.test(combined)) return "warm";
    return "clue";
  }

  if (tone === "dark") {
    if (/審判|血|死|軀殼|腐|門外|黑影|怪物|逃/.test(combined)) return "danger";
    if (/懷錶|法陣|輪迴|時間|詛咒|因果|永冬/.test(combined)) return "curse";
    if (/馬羅|墓|雪人|哭|想不起來|上一輪|遺忘/.test(combined)) return "sorrow";
    return "whisper";
  }

  // Character signature colors: Maro = blue (sorrow), Mash = red (danger)
  if (/馬羅|無名靈魂/.test(title)) return "sorrow";
  if (/馬許/.test(title)) return "danger";

  // tone === "egg"
  if (/熱可可|暖|棉花糖|圍巾|點亮|太陽|壁爐|烤/.test(combined)) return "warm";
  if (/春|花|雛菊|黎明|希望|生機/.test(combined)) return "hope";
  if (/懷錶|線索|鑰匙|石鎖|法陣|地圖/.test(combined)) return "clue";
  if (/悲傷|墓|哭|想念|凍僵|孤單/.test(combined)) return "sorrow";
  if (/低語|模糊|殘響|微弱/.test(combined)) return "whisper";
  return "normal";
}
