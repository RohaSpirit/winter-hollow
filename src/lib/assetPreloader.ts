import { FISHING_LOOT_TABLE, SCENE_ASSETS } from "@/data/sceneData";
import type { SceneId } from "@/types";

type LoadPriority = "high" | "low";

const MAX_PREFETCH_CONCURRENCY = 2;

const imageCache = new Map<string, HTMLImageElement>();
const pendingLoads = new Map<string, Promise<void>>();
const prefetchedLinkUrls = new Set<string>();
const prefetchQueue: string[] = [];
const queuedUrls = new Set<string>();

let activePrefetchCount = 0;
let idleDrainScheduled = false;
let backgroundWarmupStarted = false;

/**
 * 登入標題、選角與初醒劇情立即需要的關鍵素材
 */
export const CRITICAL_OPENING_ASSETS: readonly string[] = [
  SCENE_ASSETS.openingNotebook,
  SCENE_ASSETS.openingAltarDay,
  SCENE_ASSETS.openingAltarNight,
  SCENE_ASSETS.playerBoy,
  SCENE_ASSETS.playerGirl,
  SCENE_ASSETS.introWakeBlur,
  SCENE_ASSETS.introWakeSnow,
  SCENE_ASSETS.introMeetMash,
];

/**
 * 首屏進入樹洞時立即需要的關鍵圖層（配合 index.html 的 <link rel="preload">）
 */
export const CRITICAL_HOLLOW_ASSETS: readonly string[] = [
  SCENE_ASSETS.base,
  SCENE_ASSETS.shelves,
  SCENE_ASSETS.bed,
  SCENE_ASSETS.mouse,
  SCENE_ASSETS.elf,
  SCENE_ASSETS.characters,
  SCENE_ASSETS.foreground,
  SCENE_ASSETS.scrollBanner,
  SCENE_ASSETS.checklistScroll,
];

/**
 * 每個場景的相鄰下一步與互動素材（用於 Contextual Prefetch）
 */
const SCENE_ADJACENT_ASSETS: Record<SceneId, readonly string[]> = {
  hollow: [
    SCENE_ASSETS.storyFootprintsCg,
    SCENE_ASSETS.baseDoorOpen,
    SCENE_ASSETS.baseNight,
    SCENE_ASSETS.elfCheer,
    SCENE_ASSETS.elfEvil,
    SCENE_ASSETS.forestDay,
    SCENE_ASSETS.forestNight,
    SCENE_ASSETS.emoteIdea,
    SCENE_ASSETS.emoteMusic,
    SCENE_ASSETS.emoteZzz,
    SCENE_ASSETS.emoteHeart,
    SCENE_ASSETS.emoteQuestion,
  ],
  forest: [
    SCENE_ASSETS.expeditionForestBg,
    SCENE_ASSETS.villageGateBg,
    SCENE_ASSETS.villageMarketBg,
    SCENE_ASSETS.villageCenterBg,
    SCENE_ASSETS.villageShrineBg,
    SCENE_ASSETS.npcVillagerHunter,
    SCENE_ASSETS.npcVillagerGrandma,
    SCENE_ASSETS.npcVillagerGirl,
    SCENE_ASSETS.npcVillagerPeddler,
    SCENE_ASSETS.npcVillagerWidow,
    SCENE_ASSETS.npcVillagerWatchman,
    SCENE_ASSETS.npcVillagerGloves,
    SCENE_ASSETS.npcVillagerHealer,
    SCENE_ASSETS.npcVillagerBoy,
    SCENE_ASSETS.npcVillagerBrokenblade,
    SCENE_ASSETS.npcVillagerPostman,
    SCENE_ASSETS.bossSilentSwordsman,
    SCENE_ASSETS.bossSwordIdleSheet,
    SCENE_ASSETS.bossSwordWalkSheet,
    SCENE_ASSETS.bossSwordRunSheet,
    SCENE_ASSETS.bossSwordThrustSheet,
    SCENE_ASSETS.bossSwordCleaveSheet,
    SCENE_ASSETS.bossSwordSweepSheet,
    SCENE_ASSETS.bossSwordFrostquakeSheet,
    SCENE_ASSETS.bossSwordCrescentSheet,
    SCENE_ASSETS.bossSwordLightningSheet,
    SCENE_ASSETS.bossSwordUltimateSheet,
    SCENE_ASSETS.bossSwordDefeatSheet,
    SCENE_ASSETS.bossSwordDefeatGif,
    SCENE_ASSETS.bossSwordEarthSlashSheet,
    SCENE_ASSETS.bossSwordGravityCastSheet,
    SCENE_ASSETS.bossSwordStomp,
    SCENE_ASSETS.bossSwordWarcry,
    SCENE_ASSETS.bossSwordDimensionSheet,
    SCENE_ASSETS.bossSwordCrimsonRainSheet,
    SCENE_ASSETS.bossSwordSkyJumpSheet,
    SCENE_ASSETS.kaiWhiteIdleSheet,
    SCENE_ASSETS.kaiWhiteHoverSheet,
    SCENE_ASSETS.kaiWhiteAwakenSheet,
    SCENE_ASSETS.kaiWhiteDaybreakSheet,
    SCENE_ASSETS.kaiWhiteEchoSheet,
    SCENE_ASSETS.kaiWhiteExcaliburSheet,
    SCENE_ASSETS.kaiWhiteHeavenSheet,
    SCENE_ASSETS.kaiWhiteReleaseSheet,
    SCENE_ASSETS.kaiWhiteFinaleSheet,
    SCENE_ASSETS.kaiWhiteLowSheet,
    SCENE_ASSETS.kaiWhiteParrySheet,
    SCENE_ASSETS.kaiWhitePlungeSheet,
    SCENE_ASSETS.kaiWhiteRiseSheet,
    SCENE_ASSETS.kaiWhiteThrustSheet,
    SCENE_ASSETS.bossKaiPureWhitePortrait,
    SCENE_ASSETS.whiteCourtBg,
    SCENE_ASSETS.whiteKingSlashCrack,
    SCENE_ASSETS.whiteKingSevenStar,
    SCENE_ASSETS.whiteKingFeathersGif,
    SCENE_ASSETS.whiteKingCoronationGif,
    SCENE_ASSETS.whiteKingCrownPortrait,
    SCENE_ASSETS.whiteKingCapeGif,
    SCENE_ASSETS.whiteKingChargeGif,
    SCENE_ASSETS.whiteKingKnight1Gif,
    SCENE_ASSETS.whiteKingKnight2Gif,
    SCENE_ASSETS.whiteKingKnight3Gif,
    SCENE_ASSETS.whiteKingKnight4Gif,
    SCENE_ASSETS.whiteKingKnight5Gif,
    SCENE_ASSETS.whiteKingKnight6Gif,
    SCENE_ASSETS.whiteKingKnight7Gif,
    SCENE_ASSETS.whiteKingKnight8Gif,
    SCENE_ASSETS.fxVineSpikeSheet,
    SCENE_ASSETS.fxSandWhirlwindSheet,
    SCENE_ASSETS.fxGravityCircleSheet,
    SCENE_ASSETS.fxDimensionSlashSheet,
    SCENE_ASSETS.fxGoldenThunderSheet,
    SCENE_ASSETS.fxKaiSoulOrb,
    SCENE_ASSETS.villagePortalGate,
    SCENE_ASSETS.villageBldgInn,
    SCENE_ASSETS.villageBldgHerb,
    SCENE_ASSETS.villageBldgBakery,
    SCENE_ASSETS.villageBldgCottage,
    SCENE_ASSETS.villageBldgTownhall,
    SCENE_ASSETS.villageBldgSmithy,
    SCENE_ASSETS.villageBldgManor,
    SCENE_ASSETS.villageBldgGable,
    SCENE_ASSETS.villageBldgDuplex,
    SCENE_ASSETS.villageBldgRoundtower,
    SCENE_ASSETS.villageBldgLodge,
    SCENE_ASSETS.villageBldgChalet,
    SCENE_ASSETS.villageStreetFloor,
    SCENE_ASSETS.expeditionPortalSheet,
    SCENE_ASSETS.playerBoyAttack,
    SCENE_ASSETS.playerBoyWalk,
    SCENE_ASSETS.playerBoyJump,
    SCENE_ASSETS.playerBoyDoubleJump,
    SCENE_ASSETS.playerBoyCrouch,
    SCENE_ASSETS.playerBoyKnockdown,
    SCENE_ASSETS.playerGirlAttack,
    SCENE_ASSETS.playerGirlWalk,
    SCENE_ASSETS.playerGirlJump,
    SCENE_ASSETS.playerGirlDoubleJump,
    SCENE_ASSETS.playerGirlCrouch,
    SCENE_ASSETS.playerGirlKnockdown,
    SCENE_ASSETS.mobCaterpillarSheet,
    SCENE_ASSETS.mobIceMothSheet,
    SCENE_ASSETS.mobGhostLanternSheet,
    SCENE_ASSETS.crossroadsDay,
    SCENE_ASSETS.crossroadsNight,
    SCENE_ASSETS.crossroadsBlockedDay,
    SCENE_ASSETS.crossroadsBlockedNight,
    SCENE_ASSETS.canyonDay,
    SCENE_ASSETS.canyonNight,
    SCENE_ASSETS.snowman,
    SCENE_ASSETS.ladybug,
  ],
  crossroads: [
    SCENE_ASSETS.expeditionLakeBg,
    SCENE_ASSETS.expeditionGraveBg,
    SCENE_ASSETS.expeditionCanyonBg,
    SCENE_ASSETS.mobBlueCandleSheet,
    SCENE_ASSETS.mobMushroomSpiderSheet,
    SCENE_ASSETS.lakeDay,
    SCENE_ASSETS.lakeNight,
    SCENE_ASSETS.graveDay,
    SCENE_ASSETS.graveNight,
    SCENE_ASSETS.canyonDay,
    SCENE_ASSETS.canyonNight,
  ],
  lake: [
    SCENE_ASSETS.goldenWormFloor,
    SCENE_ASSETS.goldenWormEmergeSheet,
    SCENE_ASSETS.goldenWormRoarSheet,
    SCENE_ASSETS.goldenWormIdleSheet,
    SCENE_ASSETS.goldenWormFireballSheet,
    SCENE_ASSETS.goldenWormTailwhipSheet,
    SCENE_ASSETS.goldenWormBiteSheet,
    SCENE_ASSETS.goldenWormHeadbuttSheet,
    SCENE_ASSETS.goldenWormDiveSheet,
    SCENE_ASSETS.goldenWormNeedlesSheet,
    SCENE_ASSETS.goldenWormWhirlwindSheet,
    SCENE_ASSETS.goldenWormMuscleSheet,
    SCENE_ASSETS.goldenWormDiscoSheet,
    SCENE_ASSETS.goldenWormAngelSheet,
    SCENE_ASSETS.goldenWormMagicalSheet,
    SCENE_ASSETS.goldenWormSamuraiSheet,
    SCENE_ASSETS.goldenWormChefSheet,
    SCENE_ASSETS.goldenWormKnightSheet,
    SCENE_ASSETS.goldenWormKingSheet,
    SCENE_ASSETS.goldenWormDefeatSheet,
    SCENE_ASSETS.goldenOperaBg,
    ...SCENE_ASSETS.goldenChoirSheets,
    SCENE_ASSETS.questTarget,
    SCENE_ASSETS.questHerb,
    SCENE_ASSETS.questBread,
    SCENE_ASSETS.questBrazier,
    SCENE_ASSETS.questWatch,
    SCENE_ASSETS.questEmblem,
    SCENE_ASSETS.questBell,
    SCENE_ASSETS.questLetter,
    SCENE_ASSETS.questCandle,
    SCENE_ASSETS.fxPurplePillarSheet,
    SCENE_ASSETS.fxSakuraSlashSheet,
    SCENE_ASSETS.fxSakuraWaveSheet,
    ...SCENE_ASSETS.chefFoodSprites,
    SCENE_ASSETS.mobCrystalBeetleSheet,
    ...SCENE_ASSETS.fishingRodFrames,
    ...FISHING_LOOT_TABLE.map((item) => item.src),
  ],
  grave: [
    SCENE_ASSETS.johnDoeSpirit,
    SCENE_ASSETS.maroSpiritFaceless,
    SCENE_ASSETS.maroSpiritCalm,
    SCENE_ASSETS.maroSpiritCrying,
    SCENE_ASSETS.maroWarmSmile,
    SCENE_ASSETS.maroPhase1,
    SCENE_ASSETS.maroPhase2,
    SCENE_ASSETS.maroPhase3,
    SCENE_ASSETS.maroMemory1,
    SCENE_ASSETS.maroMemory2,
    SCENE_ASSETS.maroMemory3,
    SCENE_ASSETS.maroMemory4,
    SCENE_ASSETS.maroMemory5,
    SCENE_ASSETS.maroMemory6,
    SCENE_ASSETS.maroMemory7,
    SCENE_ASSETS.maroMemory8,
  ],
  canyon: [
    SCENE_ASSETS.cave,
    SCENE_ASSETS.caveShattered,
    SCENE_ASSETS.sewnBook,
    SCENE_ASSETS.unreachedPhase1,
    SCENE_ASSETS.unreachedPhase2,
    SCENE_ASSETS.unreachedPhase2Clock,
    SCENE_ASSETS.unreachedPhase2Legion,
    SCENE_ASSETS.unreachedPhase3,
    SCENE_ASSETS.playerSpriteBoy,
    SCENE_ASSETS.playerSpriteGirl,
    SCENE_ASSETS.klotskiGateClosed,
    SCENE_ASSETS.klotskiGateOpen,
    SCENE_ASSETS.klotskiBoard,
    SCENE_ASSETS.klotskiWatch,
    SCENE_ASSETS.klotskiHBar,
    SCENE_ASSETS.klotskiVBlue,
    SCENE_ASSETS.klotskiVRed,
    SCENE_ASSETS.klotskiSSnow,
    SCENE_ASSETS.klotskiSHex,
    SCENE_ASSETS.mobBoneBatSheet,
    SCENE_ASSETS.mobWoodClawSheet,
    SCENE_ASSETS.mobMushroomSpiderSheet,
    SCENE_ASSETS.fxIceSpikeSheet,
    SCENE_ASSETS.fxFrostSnowflakeOrbSheet,
    SCENE_ASSETS.fxGoldFrostStarburstSheet,
    SCENE_ASSETS.fxIceCometOrbSheet,
  ],
  cave: [
    SCENE_ASSETS.bossHappy,
    SCENE_ASSETS.bossDark,
    SCENE_ASSETS.bossReach,
    SCENE_ASSETS.bossPhase1,
    SCENE_ASSETS.bossPhase2,
    ...SCENE_ASSETS.bossPhase1To2Frames,
    SCENE_ASSETS.bossPhase2To3,
    SCENE_ASSETS.bossPhase3,
    SCENE_ASSETS.bossSkillPhase3,
    SCENE_ASSETS.maroGuardBoy,
    SCENE_ASSETS.maroGuardGirl,
    SCENE_ASSETS.bossFarewell,
    SCENE_ASSETS.bossSigil,
    SCENE_ASSETS.bossIceFloor,
    SCENE_ASSETS.bossMushroomBomb,
    ...SCENE_ASSETS.bossMushroomExpFrames,
    SCENE_ASSETS.bossRootSpike,
    SCENE_ASSETS.bossMushroomMinion,
    SCENE_ASSETS.bossSkillSlash,
    SCENE_ASSETS.bossSkillRoar,
    SCENE_ASSETS.bossSkillBeam,
    SCENE_ASSETS.bossSkillMushroom,
    SCENE_ASSETS.fxIceSpikeSheet,
    SCENE_ASSETS.fxFrostSnowflakeOrbSheet,
    SCENE_ASSETS.fxGoldFrostStarburstSheet,
    SCENE_ASSETS.fxIceCometOrbSheet,
    SCENE_ASSETS.fxGoldFireworkBurstSheet,
    SCENE_ASSETS.boss2dMashSpike,
    SCENE_ASSETS.boss2dMashBeam,
    SCENE_ASSETS.boss2dMashClaw,
    SCENE_ASSETS.boss2dBeastWalkGif,
    SCENE_ASSETS.boss2dBeastRunGif,
    SCENE_ASSETS.boss2dBeastRoarGif,
    SCENE_ASSETS.boss2dBeastClawGif,
    SCENE_ASSETS.boss2dBeastTentacleGif,
    SCENE_ASSETS.boss2dTransformGif,
    SCENE_ASSETS.boss2dKnightGreatswordGif,
    SCENE_ASSETS.boss2dKnightGreataxeGif,
    SCENE_ASSETS.boss2dKnightHammerGif,
    SCENE_ASSETS.boss2dKnightWhipSpearGif,
    SCENE_ASSETS.boss2dKnightDualFistGif,
    SCENE_ASSETS.boss2dKnightComboGif,
    SCENE_ASSETS.boss2dKnightBioweaponGif,
    SCENE_ASSETS.boss2dKnightBowGif,
    SCENE_ASSETS.boss2dKnightNineGridGif,
    SCENE_ASSETS.boss2dCrimsonRealmBg,
    SCENE_ASSETS.boss2dKnightPistolGif,
    SCENE_ASSETS.boss2dFxRedGoldBurstGif,
    SCENE_ASSETS.boss2dFxBowVolleyGif,
    SCENE_ASSETS.boss2dFxBowAssaultGif,
    SCENE_ASSETS.boss2dFxWhipLashGif,
    SCENE_ASSETS.boss2dFxDualCrossGif,
    SCENE_ASSETS.boss2dFxHammerQuakeGif,
    SCENE_ASSETS.boss2dFxAxeVortexGif,
    SCENE_ASSETS.boss2dFxSwordPillarGif,
    SCENE_ASSETS.boss2dCaveFloorPng,
    SCENE_ASSETS.boss2dFxTentacleLashGif,
    SCENE_ASSETS.boss2dFxBeastClawSlashGif,
    SCENE_ASSETS.boss2dFxMouthBeamGif,
    SCENE_ASSETS.boss2dFxCannonBeamGif,
    SCENE_ASSETS.boss2dBeastCollapseGif,
    SCENE_ASSETS.boss2dKnightLookSnowGif,
    SCENE_ASSETS.boss2dKnightSpearGif,
    SCENE_ASSETS.playerBoyAttackUppercutGif,
    SCENE_ASSETS.playerBoyAttackThrustGif,
    SCENE_ASSETS.playerBoyAttackSpinGif,
    SCENE_ASSETS.playerGirlAttackUppercutGif,
    SCENE_ASSETS.playerGirlAttackThrustGif,
    SCENE_ASSETS.playerGirlAttackSpinGif,
    SCENE_ASSETS.fxDoubleJumpBoyGif,
    SCENE_ASSETS.fxDoubleJumpGirlGif,
    SCENE_ASSETS.playerBoyIdleGif,
    SCENE_ASSETS.playerGirlIdleGif,
    SCENE_ASSETS.mashEnd01Male,
    SCENE_ASSETS.mashEnd01Female,
    SCENE_ASSETS.mashEnd02Male,
    SCENE_ASSETS.mashEnd02Female,
    SCENE_ASSETS.mashEnd03Male,
    SCENE_ASSETS.mashEnd03Female,
    SCENE_ASSETS.mashEnd04,
    SCENE_ASSETS.mashEnd05,
    SCENE_ASSETS.mashEnd06,
    SCENE_ASSETS.mashEnd07,
    SCENE_ASSETS.mashEnd08,
    SCENE_ASSETS.mashEnd09,
  ],
};

/**
 * 其餘次要變體與結局素材（於背景閒置時低優先級預取）
 */
const BACKGROUND_IDLE_ASSETS: readonly string[] = [
  SCENE_ASSETS.worldMap,
  SCENE_ASSETS.baseBloodMoon,
  SCENE_ASSETS.baseMonster,
  SCENE_ASSETS.elfRotten,
  SCENE_ASSETS.mouseBone,
  SCENE_ASSETS.monsterCaught,
  SCENE_ASSETS.endingBadCorpses,
  SCENE_ASSETS.endingGoodSpring,
  ...SCENE_ADJACENT_ASSETS.crossroads,
  ...SCENE_ADJACENT_ASSETS.canyon,
  ...SCENE_ADJACENT_ASSETS.grave,
  ...SCENE_ADJACENT_ASSETS.lake,
  ...SCENE_ADJACENT_ASSETS.cave,
];

function isSaveDataEnabled(): boolean {
  if (typeof navigator === "undefined") return false;
  const conn = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  return Boolean(conn?.saveData);
}

function scheduleIdleTask(cb: () => void, timeoutMs = 1500): void {
  if (typeof window === "undefined") return;
  const win = window as Window & {
    requestIdleCallback?: (
      callback: () => void,
      options?: { timeout: number },
    ) => number;
  };
  if (typeof win.requestIdleCallback === "function") {
    win.requestIdleCallback(cb, { timeout: timeoutMs });
  } else {
    window.setTimeout(cb, 120);
  }
}

function injectPrefetchLink(src: string): void {
  if (typeof document === "undefined") return;
  if (prefetchedLinkUrls.has(src)) return;
  prefetchedLinkUrls.add(src);

  const link = document.createElement("link");
  link.rel = "prefetch";
  link.as = "image";
  link.href = src;
  document.head.appendChild(link);
}

function loadSingleAsset(src: string, priority: LoadPriority): Promise<void> {
  if (typeof Image === "undefined") return Promise.resolve();

  const cached = imageCache.get(src);
  if (cached?.complete && cached.naturalWidth > 0) {
    return Promise.resolve();
  }

  const existing = pendingLoads.get(src);
  if (existing) return existing;

  const promise = new Promise<void>((resolve) => {
    const img = new Image();
    img.decoding = "async";
    if ("fetchPriority" in img) {
      img.fetchPriority = priority;
    }

    const finalize = () => {
      pendingLoads.delete(src);
      resolve();
    };

    img.onload = () => {
      imageCache.set(src, img);
      finalize();
    };
    img.onerror = finalize;
    img.src = src;

    if (img.complete && img.naturalWidth > 0) {
      imageCache.set(src, img);
      finalize();
    }
  });

  pendingLoads.set(src, promise);
  return promise;
}

function drainPrefetchQueue(): void {
  idleDrainScheduled = false;
  while (
    activePrefetchCount < MAX_PREFETCH_CONCURRENCY &&
    prefetchQueue.length > 0
  ) {
    const nextSrc = prefetchQueue.shift();
    if (!nextSrc) continue;
    queuedUrls.delete(nextSrc);

    const cached = imageCache.get(nextSrc);
    if (cached?.complete && cached.naturalWidth > 0) continue;

    activePrefetchCount += 1;
    injectPrefetchLink(nextSrc);
    void loadSingleAsset(nextSrc, "low").finally(() => {
      activePrefetchCount -= 1;
      if (prefetchQueue.length > 0 && !idleDrainScheduled) {
        idleDrainScheduled = true;
        scheduleIdleTask(drainPrefetchQueue, 1200);
      }
    });
  }
}

/**
 * 立即預載高優先級素材（例如首屏或即將顯示的互動圖片）
 */
export function preloadAssets(urls: readonly string[]): Promise<void[]> {
  return Promise.all(urls.map((url) => loadSingleAsset(url, "high")));
}

/**
 * 將素材加入低優先級、限流且閒置執行的 Prefetch 佇列
 */
export function prefetchAssets(
  urls: readonly string[],
  front = false,
): void {
  if (isSaveDataEnabled()) return;

  const additions: string[] = [];
  for (const url of urls) {
    const cached = imageCache.get(url);
    if (cached?.complete && cached.naturalWidth > 0) continue;
    if (pendingLoads.has(url) || queuedUrls.has(url)) continue;
    queuedUrls.add(url);
    additions.push(url);
  }

  if (additions.length === 0) return;

  if (front) {
    prefetchQueue.unshift(...additions);
  } else {
    prefetchQueue.push(...additions);
  }

  if (!idleDrainScheduled && activePrefetchCount < MAX_PREFETCH_CONCURRENCY) {
    idleDrainScheduled = true;
    scheduleIdleTask(drainPrefetchQueue, 800);
  }
}

/**
 * 根據玩家目前所在的場景，將相鄰場景與互動素材插隊至 Prefetch 佇列前端
 */
export function prefetchForScene(scene: SceneId): void {
  const targets = SCENE_ADJACENT_ASSETS[scene];
  if (targets.length > 0) {
    prefetchAssets(targets, true);
  }
}

/**
 * 在首屏關鍵圖層載入完成後啟動背景閒置預取，避免與首屏搶頻寬
 */
export function startBackgroundAssetWarmup(): void {
  if (backgroundWarmupStarted || isSaveDataEnabled()) return;
  backgroundWarmupStarted = true;

  void preloadAssets(CRITICAL_OPENING_ASSETS).then(() => {
    void preloadAssets(CRITICAL_HOLLOW_ASSETS).then(() => {
      prefetchAssets(SCENE_ADJACENT_ASSETS.hollow, true);
      scheduleIdleTask(() => {
        prefetchAssets(BACKGROUND_IDLE_ASSETS, false);
      }, 2500);
    });
  });
}
