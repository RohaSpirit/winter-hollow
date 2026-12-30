export type NineWeaponStageId =
  | "awaken"
  | "bow"
  | "pistol"
  | "whip"
  | "spear"
  | "dual_blades"
  | "gauntlets"
  | "hammer"
  | "axe"
  | "greatsword"
  | "recovery";

export interface NineWeaponStageConfig {
  id: NineWeaponStageId;
  weaponName: string;
  startSec: number;
  endSec: number;
  quote: string;
}

export const NINE_WEAPON_TRIGGER_HP_RATIO = 0;
export const NINE_WEAPON_TOTAL_DURATION_SEC = 15.85;

export interface NineWeaponCutsceneSlide {
  speaker: string;
  portrait: "beast" | "knight";
  line: string;
  subline: string;
}

export const NINE_WEAPON_CUTSCENE_SLIDES: readonly NineWeaponCutsceneSlide[] = [
  {
    speaker: "終焉殘軀・巨菇根獸",
    portrait: "beast",
    line: "「吼啊啊啊……還沒完……這具殘軀怎麼可能倒在這裡……！！」",
    subline:
      "巨菇根獸胸口的猩紅核心劇烈搏動，散落的菌絲與碎裂骨質開始瘋狂收縮、重鑄！",
  },
  {
    speaker: "深淵重鑄・赤紅菌鎧騎士",
    portrait: "knight",
    line: "「既然野獸的本能無法撕碎你們……那就以騎士的軀殼，奏響最後的葬禮吧！」",
    subline:
      "菌絲硬化為猩紅甲冑，巨劍自血肉中增生而出——九種武裝的輪舞即將展開！",
  },
  {
    speaker: "九相武裝・猩紅輪舞",
    portrait: "knight",
    line: "「準備好迎接九相武裝的洗禮了嗎——猩紅輪舞，覺醒！！！」",
    subline:
      "（九相武裝高速連攜：弓、銃、鞭、槍、雙刃、重拳、巨錘、巨斧與終焉大劍！）",
  },
];

export interface MashDefeatSlide {
  speaker: string;
  line: string;
  subline: string;
}

export const MASH_DEFEAT_CUTSCENE_SLIDES: readonly MashDefeatSlide[] = [
  {
    speaker: "終焉殘軀・馬許",
    line: "「不……這不可能……我怎麼可能會在這裡戰敗……？！」",
    subline:
      "巨菇根獸的殘軀在碎石間劇烈抽搐、逐漸化作飛灰，馬許不甘的嘶吼仍在洞穴中迴盪。",
  },
  {
    speaker: "終焉殘軀・馬許",
    line: "「連九相武裝都攔不住你們嗎……那……我唯一的弟弟究竟該怎麼辦……？！」",
    subline:
      "他死死抓著逐漸消散的猩紅微光，滿是不甘與動搖的疑問在洞穴中迴盪——最終結局即將展開。",
  },
];

export const NINE_WEAPON_STAGES: readonly NineWeaponStageConfig[] = [
  {
    id: "awaken",
    weaponName: "覺醒・仰首迎雪",
    startSec: 0,
    endSec: 8.0,
    quote: "「這雪，和我失去他時一樣……怎麼可能原諒那些畜生！！」",
  },
  {
    id: "bow",
    weaponName: "第一相・菇靈魔弓",
    startSec: 8.0,
    endSec: 8.65,
    quote: "「第一相・菇靈魔弓——天際箭雨！！」",
  },
  {
    id: "pistol",
    weaponName: "第二相・生物魔銃",
    startSec: 8.65,
    endSec: 9.25,
    quote: "「第二相・生物魔銃——爆裂穿甲彈！！」",
  },
  {
    id: "whip",
    weaponName: "第三相・猩紅藤鞭",
    startSec: 9.25,
    endSec: 9.85,
    quote: "「第三相・猩紅藤鞭——纏繞拉扯！！」",
  },
  {
    id: "spear",
    weaponName: "第四相・硬化長槍",
    startSec: 9.85,
    endSec: 10.45,
    quote: "「第四相・硬化長槍——破空挑飛！！」",
  },
  {
    id: "dual_blades",
    weaponName: "第五相・菌骨雙刃",
    startSec: 10.45,
    endSec: 11.1,
    quote: "「第五相・菌骨雙刃——空中交叉斬！！」",
  },
  {
    id: "gauntlets",
    weaponName: "第六相・魔鎧重拳",
    startSec: 11.1,
    endSec: 11.7,
    quote: "「第六相・魔鎧重拳——墜地轟擊！！」",
  },
  {
    id: "hammer",
    weaponName: "第七相・碎地巨錘",
    startSec: 11.7,
    endSec: 12.35,
    quote: "「第七相・碎地巨錘——震地崩裂！！」",
  },
  {
    id: "axe",
    weaponName: "第八相・深淵巨斧",
    startSec: 12.35,
    endSec: 13.05,
    quote: "「第八相・深淵巨斧——猩紅旋風！！」",
  },
  {
    id: "greatsword",
    weaponName: "第九相・終焉大劍",
    startSec: 13.05,
    endSec: 15.05,
    quote: "「第九相・終焉大劍——垂直審判光柱！！！」",
  },
  {
    id: "recovery",
    weaponName: "收招・殘軀反噬",
    startSec: 15.05,
    endSec: 15.85,
    quote: "「……不可能……這具鎧甲竟在崩解……！」",
  },
];

export function getNineWeaponStageAt(clockSec: number): NineWeaponStageConfig {
  for (let i = NINE_WEAPON_STAGES.length - 1; i >= 0; i -= 1) {
    const st = NINE_WEAPON_STAGES[i]!;
    if (clockSec >= st.startSec) {
      return st;
    }
  }
  return NINE_WEAPON_STAGES[0]!;
}
