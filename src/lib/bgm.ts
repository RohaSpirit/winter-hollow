export type BgmTrackId =
  | "harpohikunezumi"
  | "kouchanojikan"
  | "yuubenohoshi"
  | "shoujorei"
  | "yukiusaginokakekko"
  | "fjordnosundakaze"
  | "hatsuyuki"
  | "fuyunoyonoarashi"
  | "gairotounoakari"
  | "uminifuruyuki"
  | "tsukitowatashi_violin"
  | "sento2"
  | "maounoshiro"
  | "harukanikikoeru"
  | "yaminimauyuki"
  | "shinkou"
  | "liberame"
  | "fukakukuraiido"
  | "yonseinomissa"
  | "fuyunosoranomangetsu"
  | "kanashiminorensa"
  | "icarusnotsuiraku"
  | "tsukinokobune"
  | "tenshinoyume"
  | "shukumeienokoushin"
  | "tsukiakarinoteien"
  | "kaiPhase1"
  | "kaiPhase2"
  | "churchBell"
  | "famipop4"
  | "hanamatsuri"
  | "candybouquet"
  | "janegreynoshouzou"
  | "tanoshiibouken"
  | "saishuusen"
  | "hajimetenookashidukuri";

export interface BgmTrackMeta {
  id: BgmTrackId;
  src: string;
  title: string;
  /** Relative gain multiplier (0-1) to balance track loudness */
  gain?: number;
}

/**
 * 《冬日樹洞探險》主流程 BGM 曲目表（來源：甘茶の音楽工房 / Music Atelier Amacha）
 * 對應文件：docs/冬日樹洞探險_BGM配置總表.md
 */
export const BGM_TRACKS: Record<BgmTrackId, BgmTrackMeta> = {
  harpohikunezumi: {
    id: "harpohikunezumi",
    src: "./audio/bgm/harpohikunezumi.mp3",
    title: "ハープを弾くネズミ（彈豎琴的老鼠）",
    gain: 0.9,
  },
  kouchanojikan: {
    id: "kouchanojikan",
    src: "./audio/bgm/kouchanojikan.mp3",
    title: "紅茶の時間（紅茶時光）",
    gain: 0.85,
  },
  yuubenohoshi: {
    id: "yuubenohoshi",
    src: "./audio/bgm/yuubenohoshi.mp3",
    title: "夕べの星（晚星）",
    gain: 0.9,
  },
  shoujorei: {
    id: "shoujorei",
    src: "./audio/bgm/shoujorei.mp3",
    title: "少女霊（少女亡靈）",
    gain: 0.95,
  },
  yukiusaginokakekko: {
    id: "yukiusaginokakekko",
    src: "./audio/bgm/yukiusaginokakekko.mp3",
    title: "雪うさぎのかけっこ（雪兔賽跑）",
    gain: 0.85,
  },
  fjordnosundakaze: {
    id: "fjordnosundakaze",
    src: "./audio/bgm/fjordnosundakaze.mp3",
    title: "フィヨルドの澄んだ風（峽灣的清風）",
    gain: 0.9,
  },
  hatsuyuki: {
    id: "hatsuyuki",
    src: "./audio/bgm/hatsuyuki.mp3",
    title: "初雪",
    gain: 0.92,
  },
  fuyunoyonoarashi: {
    id: "fuyunoyonoarashi",
    src: "./audio/bgm/fuyunoyonoarashi.mp3",
    title: "冬の夜の嵐（冬夜風暴）",
    gain: 0.9,
  },
  gairotounoakari: {
    id: "gairotounoakari",
    src: "./audio/bgm/gairotounoakari.mp3",
    title: "街路灯の明かり（街燈的光芒）",
    gain: 0.9,
  },
  uminifuruyuki: {
    id: "uminifuruyuki",
    src: "./audio/bgm/uminifuruyuki.mp3",
    title: "海に降る雪（落入大海的雪）",
    gain: 0.92,
  },
  tsukitowatashi_violin: {
    id: "tsukitowatashi_violin",
    src: "./audio/bgm/tsukitowatashi_violin.mp3",
    title: "月と私（ヴァイオリン編）",
    gain: 0.92,
  },
  sento2: {
    id: "sento2",
    src: "./audio/bgm/sento2.mp3",
    title: "戦闘Ⅱ（戰鬥Ⅱ）",
    gain: 0.88,
  },
  maounoshiro: {
    id: "maounoshiro",
    src: "./audio/bgm/maounoshiro.mp3",
    title: "魔王の城（魔王之城）",
    gain: 0.88,
  },
  harukanikikoeru: {
    id: "harukanikikoeru",
    src: "./audio/bgm/harukanikikoeru.mp3",
    title: "遥かに聞こえる天上の嘆き（遠方傳來的天上悲嘆）",
    gain: 0.9,
  },
  yaminimauyuki: {
    id: "yaminimauyuki",
    src: "./audio/bgm/yaminimauyuki.mp3",
    title: "闇に舞う雪（黑暗中飛舞的雪）",
    gain: 0.9,
  },
  shinkou: {
    id: "shinkou",
    src: "./audio/bgm/shinkou.mp3",
    title: "侵攻",
    gain: 0.88,
  },
  liberame: {
    id: "liberame",
    src: "./audio/bgm/liberame.mp3",
    title: "リベラ・メ（拯救我）",
    gain: 0.92,
  },
  fukakukuraiido: {
    id: "fukakukuraiido",
    src: "./audio/bgm/fukakukuraiido.mp3",
    title: "深く暗い井戸（幽深漆黑的井）",
    gain: 0.9,
  },
  yonseinomissa: {
    id: "yonseinomissa",
    src: "./audio/bgm/yonseinomissa.mp3",
    title: "四声のミサ（四聲部彌撒）",
    gain: 0.9,
  },
  fuyunosoranomangetsu: {
    id: "fuyunosoranomangetsu",
    src: "./audio/bgm/fuyunosoranomangetsu.mp3",
    title: "冬の空の満月（冬日天空的滿月）",
    gain: 0.92,
  },
  kanashiminorensa: {
    id: "kanashiminorensa",
    src: "./audio/bgm/kanashiminorensa.mp3",
    title: "悲しみの連鎖（悲傷的連鎖）",
    gain: 0.9,
  },
  icarusnotsuiraku: {
    id: "icarusnotsuiraku",
    src: "./audio/bgm/icarusnotsuiraku.mp3",
    title: "イカロスの墜落（伊卡洛斯的墜落）",
    gain: 0.9,
  },
  tsukinokobune: {
    id: "tsukinokobune",
    src: "./audio/bgm/tsukinokobune.mp3",
    title: "月の小舟（月亮的小舟）",
    gain: 0.9,
  },
  tenshinoyume: {
    id: "tenshinoyume",
    src: "./audio/bgm/tenshinoyume.mp3",
    title: "天使の夢（天使之夢）",
    gain: 0.9,
  },
  shukumeienokoushin: {
    id: "shukumeienokoushin",
    src: "./audio/bgm/shukumeienokoushin.mp3",
    title: "宿命への行進（走向宿命的行進曲）",
    gain: 0.9,
  },
  tsukiakarinoteien: {
    id: "tsukiakarinoteien",
    src: "./audio/bgm/tsukiakarinoteien.mp3",
    title: "月明かりの庭園（月光下的庭園）",
    gain: 0.92,
  },
  kaiPhase1: {
    id: "kaiPhase1",
    src: "./audio/bgm/高貴なる戦闘.mp3",
    title: "高貴なる戦闘（凱・第一階段）",
    gain: 0.9,
  },
  kaiPhase2: {
    id: "kaiPhase2",
    src: "./audio/bgm/Ariadne-LastBoss.mp3",
    title: "Ariadne - Last Boss（凱・第二階段／純白型態）",
    gain: 0.92,
  },
  churchBell: {
    id: "churchBell",
    src: "./audio/bgm/Church_Bell03-03(High-Long).mp3",
    title: "聖鐘敲響（白王一閃）",
    gain: 0.95,
  },
  famipop4: {
    id: "famipop4",
    src: "./audio/bgm/famipop4.mp3",
    title: "famipop4（黃金蚯蚓王・音樂蟲型態）",
    gain: 0.92,
  },
  hanamatsuri: {
    id: "hanamatsuri",
    src: "./audio/bgm/hanamatsuri.mp3",
    title: "花祭り（黃金蚯蚓王・武士蟲型態）",
    gain: 0.92,
  },
  candybouquet: {
    id: "candybouquet",
    src: "./audio/bgm/candybouquet.mp3",
    title: "Candy Bouquet（黃金蚯蚓王・魔法少女型態）",
    gain: 0.92,
  },
  janegreynoshouzou: {
    id: "janegreynoshouzou",
    src: "./audio/bgm/janegreynoshouzou.mp3",
    title: "Jane Grey の肖像（黃金蚯蚓王・黃金蟲謳歌）",
    gain: 0.85,
  },
  tanoshiibouken: {
    id: "tanoshiibouken",
    src: "./audio/bgm/tanoshiibouken.mp3",
    title: "楽しい冒険（黃金蚯蚓王・騎士型態）",
    gain: 0.92,
  },
  saishuusen: {
    id: "saishuusen",
    src: "./audio/bgm/saishuusen.mp3",
    title: "最終戦（黃金蚯蚓王・死神型態）",
    gain: 0.92,
  },
  hajimetenookashidukuri: {
    id: "hajimetenookashidukuri",
    src: "./audio/bgm/hajimetenookashidukuri.mp3",
    title: "初めての菓子作り（黃金蚯蚓王・廚師型態）",
    gain: 0.92,
  },
};

export interface BgmPlayOptions {
  fadeOutMs?: number;
  fadeInMs?: number;
  delayMs?: number;
  restart?: boolean;
  /** Play subtle blood-drip SFX during the pause before the track fades in */
  bloodDripBeforeStart?: boolean;
}

/**
 * 補齊後的 9 個場景配樂對應（全部選定完畢）。
 */
export const PENDING_SCENE_BGM: Record<
  | "grave"
  | "cave"
  | "maroDeathTruth"
  | "maroPhase1"
  | "maroPhase2"
  | "mashPreBattle"
  | "goodEnding"
  | "darkEnding"
  | "finalQuote",
  BgmTrackId | null
> = {
  grave: "fukakukuraiido", // 野外探索／無名者之墓：幽深漆黑的井
  cave: "yonseinomissa", // 峽谷底部・山洞祭壇：四聲部彌撒
  maroDeathTruth: "fuyunosoranomangetsu", // 悲泣者・馬羅／死亡真相（第 4~7 幕）：冬日天空的滿月
  maroPhase1: "kanashiminorensa", // 悲泣者・馬羅／第一階段戰鬥：悲傷的連鎖
  maroPhase2: "icarusnotsuiraku", // 悲泣者・馬羅／第二階段戰鬥：伊卡洛斯的墜落
  mashPreBattle: "tsukinokobune", // 執念菌主・馬許／最終戰前對話：月亮的小舟
  goodEnding: "tenshinoyume", // 結局／救贖結局・走向下一個四季：天使之夢
  darkEnding: "shukumeienokoushin", // 結局／黑暗結局・繼續輪迴：走向宿命的行進曲
  finalQuote: "tsukiakarinoteien", // 結局／結局核心獨白：月光下的庭園
};
