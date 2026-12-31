import { SCENE_ASSETS } from "@/data/sceneData";
import { preloadSpriteClips } from "@/engine/sprite/SpriteLoader";
import type {
  CharacterSpritePack,
  LoadedSpriteClip,
  SpriteClipSpec,
} from "@/engine/sprite/types";
import type { PlayerGender } from "@/types";

const BASE_VISUAL_HEIGHT = 106;

const BOY_DEFAULT_PACK: CharacterSpritePack = {
  id: "default-boy",
  displayName: "提燈少年（預設）",
  clips: {
    idle: {
      id: "boy-idle-gif",
      src: SCENE_ASSETS.playerBoyIdleGif,
      kind: "gif",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
      removeBlackBg: true,
    },
    idleFallback: {
      id: "boy-idle-static",
      src: SCENE_ASSETS.playerBoyWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    walk: {
      id: "boy-walk",
      src: SCENE_ASSETS.playerBoyWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    jump: {
      id: "boy-jump",
      src: SCENE_ASSETS.playerBoyJump,
      kind: "static",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    doubleJump: {
      id: "boy-double-jump",
      src: SCENE_ASSETS.playerBoyDoubleJump,
      kind: "static",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    crouch: {
      id: "boy-crouch",
      src: SCENE_ASSETS.playerBoyCrouch,
      kind: "static",
      targetVisualHeight: 87,
      footOffsetY: 2,
    },
    knockdown: {
      id: "boy-knockdown",
      src: SCENE_ASSETS.playerBoyKnockdown,
      kind: "static",
      targetVisualHeight: 80,
      footOffsetY: 2,
    },
    dash: {
      id: "boy-dash",
      src: SCENE_ASSETS.playerBoyWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    attackFallback: {
      id: "boy-atk-fallback",
      src: SCENE_ASSETS.playerBoyAttack,
      kind: "static",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    attacks: {
      uppercut: {
        id: "boy-atk-uppercut",
        src: SCENE_ASSETS.playerBoyAttackUppercutGif,
        kind: "gif",
        targetVisualHeight: 102,
        fixedDrawHeight: 128,
        footOffsetY: 8,
        removeBlackBg: true,
        loop: false,
      },
      thrust: {
        id: "boy-atk-thrust",
        src: SCENE_ASSETS.playerBoyAttackThrustGif,
        kind: "gif",
        targetVisualHeight: 106,
        fixedDrawHeight: 128,
        footOffsetY: 8,
        removeBlackBg: true,
        loop: false,
      },
      spin: {
        id: "boy-atk-spin",
        src: SCENE_ASSETS.playerBoyAttackSpinGif,
        kind: "gif",
        targetVisualHeight: 106,
        fixedDrawHeight: 128,
        footOffsetY: 8,
        removeBlackBg: true,
        loop: false,
      },
    },
  },
};

const GIRL_DEFAULT_PACK: CharacterSpritePack = {
  id: "default-girl",
  displayName: "暖意少女（預設）",
  clips: {
    idle: {
      id: "girl-idle-gif",
      src: SCENE_ASSETS.playerGirlIdleGif,
      kind: "gif",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
      removeBlackBg: true,
    },
    idleFallback: {
      id: "girl-idle-static",
      src: SCENE_ASSETS.playerGirlWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    walk: {
      id: "girl-walk",
      src: SCENE_ASSETS.playerGirlWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    jump: {
      id: "girl-jump",
      src: SCENE_ASSETS.playerGirlJump,
      kind: "static",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    doubleJump: {
      id: "girl-double-jump",
      src: SCENE_ASSETS.playerGirlDoubleJump,
      kind: "static",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    crouch: {
      id: "girl-crouch",
      src: SCENE_ASSETS.playerGirlCrouch,
      kind: "static",
      targetVisualHeight: 87,
      footOffsetY: 2,
    },
    knockdown: {
      id: "girl-knockdown",
      src: SCENE_ASSETS.playerGirlKnockdown,
      kind: "static",
      targetVisualHeight: 80,
      footOffsetY: 2,
    },
    dash: {
      id: "girl-dash",
      src: SCENE_ASSETS.playerGirlWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    attackFallback: {
      id: "girl-atk-fallback",
      src: SCENE_ASSETS.playerGirlAttack,
      kind: "static",
      targetVisualHeight: BASE_VISUAL_HEIGHT,
      footOffsetY: 2,
    },
    attacks: {
      uppercut: {
        id: "girl-atk-uppercut",
        src: SCENE_ASSETS.playerGirlAttackUppercutGif,
        kind: "gif",
        targetVisualHeight: 104,
        fixedDrawHeight: 128,
        footOffsetY: 8,
        removeBlackBg: true,
        loop: false,
      },
      thrust: {
        id: "girl-atk-thrust",
        src: SCENE_ASSETS.playerGirlAttackThrustGif,
        kind: "gif",
        targetVisualHeight: 106,
        fixedDrawHeight: 128,
        footOffsetY: 8,
        removeBlackBg: true,
        loop: false,
      },
      spin: {
        id: "girl-atk-spin",
        src: SCENE_ASSETS.playerGirlAttackSpinGif,
        kind: "gif",
        targetVisualHeight: 104,
        fixedDrawHeight: 134,
        footOffsetY: 8,
        removeBlackBg: true,
        loop: false,
      },
    },
  },
};

// 黃金毛蟲冬裝：統一鎖定 320px 格與 360px 格渲染高度，確保跳躍/蹲下/三連招頭身比例 100% 一致
const CATERPILLAR_CELL_320_H = 131;
const CATERPILLAR_ATK1_H = Math.round(CATERPILLAR_CELL_320_H * 0.98);
const CATERPILLAR_ATK2_H = Math.round(CATERPILLAR_CELL_320_H * 1.24);
const CATERPILLAR_ATK3_H = Math.round(CATERPILLAR_CELL_320_H * 1.44);

const GIRL_CATERPILLAR_PACK: CharacterSpritePack = {
  id: "girl-caterpillar",
  displayName: "黃金毛蟲連帽冬裝",
  clips: {
    idle: {
      id: "girl-cat-idle-sheet",
      src: SCENE_ASSETS.playerGirlCaterpillarIdle,
      kind: "sheet",
      frames: 4,
      fps: 4.5,
      targetVisualHeight: 118,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 2,
    },
    idleFallback: {
      id: "girl-cat-idle-static",
      src: SCENE_ASSETS.playerGirlCaterpillarWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 118,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 2,
    },
    walk: {
      id: "girl-cat-walk",
      src: SCENE_ASSETS.playerGirlCaterpillarWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 118,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 2,
    },
    jump: {
      id: "girl-cat-jump",
      src: SCENE_ASSETS.playerGirlCaterpillarJump,
      kind: "static",
      targetVisualHeight: 118,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 6,
    },
    doubleJump: {
      id: "girl-cat-double-jump",
      src: SCENE_ASSETS.playerGirlCaterpillarDoubleJump,
      kind: "static",
      targetVisualHeight: 118,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 16,
    },
    crouch: {
      id: "girl-cat-crouch",
      src: SCENE_ASSETS.playerGirlCaterpillarCrouch,
      kind: "static",
      targetVisualHeight: 98,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 2,
    },
    knockdown: {
      id: "girl-cat-knockdown",
      src: SCENE_ASSETS.playerGirlCaterpillarKnockdown,
      kind: "static",
      targetVisualHeight: 88,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 2,
    },
    dash: {
      id: "girl-cat-dash",
      src: SCENE_ASSETS.playerGirlCaterpillarWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 118,
      fixedDrawHeight: CATERPILLAR_CELL_320_H,
      footOffsetY: 2,
    },
    attackFallback: {
      id: "girl-cat-atk-fallback",
      src: SCENE_ASSETS.playerGirlCaterpillarAtkUppercut,
      kind: "sheet",
      frames: 4,
      fps: 14,
      targetVisualHeight: 118,
      fixedDrawHeight: CATERPILLAR_ATK1_H,
      footOffsetY: 2,
    },
    attacks: {
      uppercut: {
        id: "girl-cat-atk-uppercut",
        src: SCENE_ASSETS.playerGirlCaterpillarAtkUppercut,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 118,
        fixedDrawHeight: CATERPILLAR_ATK1_H,
        footOffsetY: 2,
        loop: false,
      },
      thrust: {
        id: "girl-cat-atk-thrust",
        src: SCENE_ASSETS.playerGirlCaterpillarAtkThrust,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 118,
        fixedDrawHeight: CATERPILLAR_ATK2_H,
        footOffsetY: 2,
        loop: false,
      },
      spin: {
        id: "girl-cat-atk-spin",
        src: SCENE_ASSETS.playerGirlCaterpillarAtkSpin,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 118,
        fixedDrawHeight: CATERPILLAR_ATK3_H,
        footOffsetY: 16,
        loop: false,
      },
    },
    projectiles: {
      uppercut: {
        id: "girl-cat-proj-uppercut",
        src: SCENE_ASSETS.fxProjCaterpillarUppercut,
        kind: "static",
        targetVisualHeight: 48,
        autoNormalizeBounds: false,
      },
      thrust: {
        id: "girl-cat-proj-thrust",
        src: SCENE_ASSETS.fxProjCaterpillarThrust,
        kind: "static",
        targetVisualHeight: 68,
        autoNormalizeBounds: false,
      },
      spin: {
        id: "girl-cat-proj-spin",
        src: SCENE_ASSETS.fxProjCaterpillarSpin,
        kind: "static",
        targetVisualHeight: 56,
        autoNormalizeBounds: false,
      },
    },
  },
};

// 黑貓斗篷少女：統一鎖定 320px 格與 360px 格渲染高度，確保全動作比例 100% 一致
const BLACKCAT_CELL_320_H = 126;
const BLACKCAT_ATK1_H = Math.round(BLACKCAT_CELL_320_H * 0.98);
const BLACKCAT_ATK2_H = Math.round(BLACKCAT_CELL_320_H * 1.24);
const BLACKCAT_ATK3_H = Math.round(BLACKCAT_CELL_320_H * 1.44);

const GIRL_BLACKCAT_PACK: CharacterSpritePack = {
  id: "girl-blackcat",
  displayName: "黑貓斗篷魔法少女",
  clips: {
    idle: {
      id: "girl-cat2-idle-sheet",
      src: SCENE_ASSETS.playerGirlBlackcatIdle,
      kind: "sheet",
      frames: 4,
      fps: 4.5,
      targetVisualHeight: 112,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 2,
    },
    idleFallback: {
      id: "girl-cat2-idle-static",
      src: SCENE_ASSETS.playerGirlBlackcatWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 112,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 2,
    },
    walk: {
      id: "girl-cat2-walk",
      src: SCENE_ASSETS.playerGirlBlackcatWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 112,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 2,
    },
    jump: {
      id: "girl-cat2-jump",
      src: SCENE_ASSETS.playerGirlBlackcatJump,
      kind: "static",
      targetVisualHeight: 112,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 6,
    },
    doubleJump: {
      id: "girl-cat2-double-jump",
      src: SCENE_ASSETS.playerGirlBlackcatDoubleJump,
      kind: "static",
      targetVisualHeight: 112,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 16,
    },
    crouch: {
      id: "girl-cat2-crouch",
      src: SCENE_ASSETS.playerGirlBlackcatCrouch,
      kind: "static",
      targetVisualHeight: 94,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 2,
    },
    knockdown: {
      id: "girl-cat2-knockdown",
      src: SCENE_ASSETS.playerGirlBlackcatKnockdown,
      kind: "static",
      targetVisualHeight: 84,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 2,
    },
    dash: {
      id: "girl-cat2-dash",
      src: SCENE_ASSETS.playerGirlBlackcatWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 112,
      fixedDrawHeight: BLACKCAT_CELL_320_H,
      footOffsetY: 2,
    },
    attackFallback: {
      id: "girl-cat2-atk-fallback",
      src: SCENE_ASSETS.playerGirlBlackcatAtkUppercut,
      kind: "sheet",
      frames: 4,
      fps: 14,
      targetVisualHeight: 112,
      fixedDrawHeight: BLACKCAT_ATK1_H,
      footOffsetY: 2,
    },
    attacks: {
      uppercut: {
        id: "girl-cat2-atk-uppercut",
        src: SCENE_ASSETS.playerGirlBlackcatAtkUppercut,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 112,
        fixedDrawHeight: BLACKCAT_ATK1_H,
        footOffsetY: 2,
        loop: false,
      },
      thrust: {
        id: "girl-cat2-atk-thrust",
        src: SCENE_ASSETS.playerGirlBlackcatAtkThrust,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 112,
        fixedDrawHeight: BLACKCAT_ATK2_H,
        footOffsetY: 2,
        loop: false,
      },
      spin: {
        id: "girl-cat2-atk-spin",
        src: SCENE_ASSETS.playerGirlBlackcatAtkSpin,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 112,
        fixedDrawHeight: BLACKCAT_ATK3_H,
        footOffsetY: 16,
        loop: false,
      },
    },
    projectiles: {
      uppercut: {
        id: "girl-cat2-proj-uppercut",
        src: SCENE_ASSETS.fxProjBlackcatUppercut,
        kind: "static",
        targetVisualHeight: 48,
        autoNormalizeBounds: false,
      },
      thrust: {
        id: "girl-cat2-proj-thrust",
        src: SCENE_ASSETS.fxProjBlackcatThrust,
        kind: "static",
        targetVisualHeight: 68,
        autoNormalizeBounds: false,
      },
      spin: {
        id: "girl-cat2-proj-spin",
        src: SCENE_ASSETS.fxProjBlackcatSpin,
        kind: "static",
        targetVisualHeight: 56,
        autoNormalizeBounds: false,
      },
    },
  },
};

// 紅帽蘑菇少女：統一鎖定 320px 格與 360px 格渲染高度
const MUSHROOM_CELL_320_H = 126;
const MUSHROOM_ATK1_H = Math.round(MUSHROOM_CELL_320_H * 0.98);
const MUSHROOM_ATK2_H = Math.round(MUSHROOM_CELL_320_H * 1.24);
const MUSHROOM_ATK3_H = Math.round(MUSHROOM_CELL_320_H * 1.44);

const GIRL_MUSHROOM_PACK: CharacterSpritePack = {
  id: "girl-mushroom",
  displayName: "紅帽蘑菇少女",
  clips: {
    idle: {
      id: "girl-mush-idle-sheet",
      src: SCENE_ASSETS.playerGirlMushroomIdle,
      kind: "sheet",
      frames: 4,
      fps: 4.5,
      targetVisualHeight: 120,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 2,
    },
    idleFallback: {
      id: "girl-mush-idle-static",
      src: SCENE_ASSETS.playerGirlMushroomWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 120,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 2,
    },
    walk: {
      id: "girl-mush-walk",
      src: SCENE_ASSETS.playerGirlMushroomWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 120,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 2,
    },
    jump: {
      id: "girl-mush-jump",
      src: SCENE_ASSETS.playerGirlMushroomJump,
      kind: "static",
      targetVisualHeight: 120,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 6,
    },
    doubleJump: {
      id: "girl-mush-double-jump",
      src: SCENE_ASSETS.playerGirlMushroomDoubleJump,
      kind: "static",
      targetVisualHeight: 120,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 16,
    },
    crouch: {
      id: "girl-mush-crouch",
      src: SCENE_ASSETS.playerGirlMushroomCrouch,
      kind: "static",
      targetVisualHeight: 98,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 6,
    },
    knockdown: {
      id: "girl-mush-knockdown",
      src: SCENE_ASSETS.playerGirlMushroomKnockdown,
      kind: "static",
      targetVisualHeight: 90,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 2,
    },
    dash: {
      id: "girl-mush-dash",
      src: SCENE_ASSETS.playerGirlMushroomWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 120,
      fixedDrawHeight: MUSHROOM_CELL_320_H,
      footOffsetY: 2,
    },
    attackFallback: {
      id: "girl-mush-atk-fallback",
      src: SCENE_ASSETS.playerGirlMushroomAtkUppercut,
      kind: "sheet",
      frames: 4,
      fps: 14,
      targetVisualHeight: 120,
      fixedDrawHeight: MUSHROOM_ATK1_H,
      footOffsetY: 2,
    },
    attacks: {
      uppercut: {
        id: "girl-mush-atk-uppercut",
        src: SCENE_ASSETS.playerGirlMushroomAtkUppercut,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 120,
        fixedDrawHeight: MUSHROOM_ATK1_H,
        footOffsetY: 2,
        loop: false,
      },
      thrust: {
        id: "girl-mush-atk-thrust",
        src: SCENE_ASSETS.playerGirlMushroomAtkThrust,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 120,
        fixedDrawHeight: MUSHROOM_ATK2_H,
        footOffsetY: 2,
        loop: false,
      },
      spin: {
        id: "girl-mush-atk-spin",
        src: SCENE_ASSETS.playerGirlMushroomAtkSpin,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 120,
        fixedDrawHeight: MUSHROOM_ATK3_H,
        footOffsetY: 16,
        loop: false,
      },
    },
    projectiles: {
      uppercut: {
        id: "girl-mush-proj-uppercut",
        src: SCENE_ASSETS.fxProjMushroomUppercut,
        kind: "static",
        targetVisualHeight: 48,
        autoNormalizeBounds: false,
      },
      thrust: {
        id: "girl-mush-proj-thrust",
        src: SCENE_ASSETS.fxProjMushroomThrust,
        kind: "static",
        targetVisualHeight: 68,
        autoNormalizeBounds: false,
      },
      spin: {
        id: "girl-mush-proj-spin",
        src: SCENE_ASSETS.fxProjMushroomSpin,
        kind: "static",
        targetVisualHeight: 56,
        autoNormalizeBounds: false,
      },
    },
  },
};

// 星月睡衣少女：統一鎖定 320px 格與 360px 格渲染高度，確保全動作比例 100% 一致
const PAJAMA_CELL_320_H = 136;
const PAJAMA_ATK1_H = Math.round(PAJAMA_CELL_320_H * 0.98);
const PAJAMA_ATK2_H = Math.round(PAJAMA_CELL_320_H * 1.24);
const PAJAMA_ATK3_H = Math.round(PAJAMA_CELL_320_H * 1.44);

const GIRL_PAJAMA_PACK: CharacterSpritePack = {
  id: "girl-pajama",
  displayName: "星月睡衣少女",
  clips: {
    idle: {
      id: "girl-pajama-idle-sheet",
      src: SCENE_ASSETS.playerGirlPajamaIdle,
      kind: "sheet",
      frames: 4,
      fps: 4.5,
      targetVisualHeight: 116,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 2,
    },
    idleFallback: {
      id: "girl-pajama-idle-static",
      src: SCENE_ASSETS.playerGirlPajamaWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 116,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 2,
    },
    walk: {
      id: "girl-pajama-walk",
      src: SCENE_ASSETS.playerGirlPajamaWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 116,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 2,
    },
    jump: {
      id: "girl-pajama-jump",
      src: SCENE_ASSETS.playerGirlPajamaJump,
      kind: "static",
      targetVisualHeight: 118,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 6,
    },
    doubleJump: {
      id: "girl-pajama-double-jump",
      src: SCENE_ASSETS.playerGirlPajamaDoubleJump,
      kind: "static",
      targetVisualHeight: 158,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 16,
    },
    crouch: {
      id: "girl-pajama-crouch",
      src: SCENE_ASSETS.playerGirlPajamaCrouch,
      kind: "static",
      targetVisualHeight: 96,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 2,
    },
    knockdown: {
      id: "girl-pajama-knockdown",
      src: SCENE_ASSETS.playerGirlPajamaKnockdown,
      kind: "static",
      targetVisualHeight: 88,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 2,
    },
    dash: {
      id: "girl-pajama-dash",
      src: SCENE_ASSETS.playerGirlPajamaWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 116,
      fixedDrawHeight: PAJAMA_CELL_320_H,
      footOffsetY: 2,
    },
    attackFallback: {
      id: "girl-pajama-atk-fallback",
      src: SCENE_ASSETS.playerGirlPajamaAtkUppercut,
      kind: "sheet",
      frames: 4,
      fps: 14,
      targetVisualHeight: 122,
      fixedDrawHeight: PAJAMA_ATK1_H,
      footOffsetY: 2,
    },
    attacks: {
      uppercut: {
        id: "girl-pajama-atk-uppercut",
        src: SCENE_ASSETS.playerGirlPajamaAtkUppercut,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 122,
        fixedDrawHeight: PAJAMA_ATK1_H,
        footOffsetY: 2,
        loop: false,
      },
      thrust: {
        id: "girl-pajama-atk-thrust",
        src: SCENE_ASSETS.playerGirlPajamaAtkThrust,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 116,
        fixedDrawHeight: PAJAMA_ATK2_H,
        footOffsetY: 2,
        loop: false,
      },
      spin: {
        id: "girl-pajama-atk-spin",
        src: SCENE_ASSETS.playerGirlPajamaAtkSpin,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 150,
        fixedDrawHeight: PAJAMA_ATK3_H,
        footOffsetY: 16,
        loop: false,
      },
    },
    projectiles: {
      uppercut: {
        id: "girl-pajama-proj-uppercut",
        src: SCENE_ASSETS.fxProjPajamaUppercut,
        kind: "static",
        targetVisualHeight: 48,
        autoNormalizeBounds: false,
      },
      thrust: {
        id: "girl-pajama-proj-thrust",
        src: SCENE_ASSETS.fxProjPajamaThrust,
        kind: "static",
        targetVisualHeight: 68,
        autoNormalizeBounds: false,
      },
      spin: {
        id: "girl-pajama-proj-spin",
        src: SCENE_ASSETS.fxProjPajamaSpin,
        kind: "static",
        targetVisualHeight: 56,
        autoNormalizeBounds: false,
      },
    },
  },
};

// 雪人少女冬日裝：統一鎖定 320px 格與 360px 格渲染高度，確保全動作比例 100% 一致
const SNOWMAN_CELL_320_H = 132;
const SNOWMAN_ATK1_H = Math.round(SNOWMAN_CELL_320_H * 0.98);
const SNOWMAN_ATK2_H = Math.round(SNOWMAN_CELL_320_H * 1.24);
const SNOWMAN_ATK3_H = Math.round(SNOWMAN_CELL_320_H * 1.44);

const GIRL_SNOWMAN_PACK: CharacterSpritePack = {
  id: "girl-snowman",
  displayName: "雪人少女冬日裝",
  clips: {
    idle: {
      id: "girl-snow-idle-sheet",
      src: SCENE_ASSETS.playerGirlSnowmanIdle,
      kind: "sheet",
      frames: 4,
      fps: 4.5,
      targetVisualHeight: 118,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 2,
    },
    idleFallback: {
      id: "girl-snow-idle-static",
      src: SCENE_ASSETS.playerGirlSnowmanWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 118,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 2,
    },
    walk: {
      id: "girl-snow-walk",
      src: SCENE_ASSETS.playerGirlSnowmanWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 118,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 2,
    },
    jump: {
      id: "girl-snow-jump",
      src: SCENE_ASSETS.playerGirlSnowmanJump,
      kind: "static",
      targetVisualHeight: 118,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 6,
    },
    doubleJump: {
      id: "girl-snow-double-jump",
      src: SCENE_ASSETS.playerGirlSnowmanDoubleJump,
      kind: "static",
      targetVisualHeight: 118,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 16,
    },
    crouch: {
      id: "girl-snow-crouch",
      src: SCENE_ASSETS.playerGirlSnowmanCrouch,
      kind: "static",
      targetVisualHeight: 96,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 2,
    },
    knockdown: {
      id: "girl-snow-knockdown",
      src: SCENE_ASSETS.playerGirlSnowmanKnockdown,
      kind: "static",
      targetVisualHeight: 88,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 2,
    },
    dash: {
      id: "girl-snow-dash",
      src: SCENE_ASSETS.playerGirlSnowmanWalk,
      kind: "sheet",
      frames: 4,
      targetVisualHeight: 118,
      fixedDrawHeight: SNOWMAN_CELL_320_H,
      footOffsetY: 2,
    },
    attackFallback: {
      id: "girl-snow-atk-fallback",
      src: SCENE_ASSETS.playerGirlSnowmanAtkUppercut,
      kind: "sheet",
      frames: 4,
      fps: 14,
      targetVisualHeight: 118,
      fixedDrawHeight: SNOWMAN_ATK1_H,
      footOffsetY: 2,
    },
    attacks: {
      uppercut: {
        id: "girl-snow-atk-uppercut",
        src: SCENE_ASSETS.playerGirlSnowmanAtkUppercut,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 118,
        fixedDrawHeight: SNOWMAN_ATK1_H,
        footOffsetY: 2,
        loop: false,
      },
      thrust: {
        id: "girl-snow-atk-thrust",
        src: SCENE_ASSETS.playerGirlSnowmanAtkThrust,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 118,
        fixedDrawHeight: SNOWMAN_ATK2_H,
        footOffsetY: 2,
        loop: false,
      },
      spin: {
        id: "girl-snow-atk-spin",
        src: SCENE_ASSETS.playerGirlSnowmanAtkSpin,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 118,
        fixedDrawHeight: SNOWMAN_ATK3_H,
        footOffsetY: 16,
        loop: false,
      },
    },
    projectiles: {
      uppercut: {
        id: "girl-snow-proj-uppercut",
        src: SCENE_ASSETS.fxProjSnowmanUppercut,
        kind: "static",
        targetVisualHeight: 48,
        autoNormalizeBounds: false,
      },
      thrust: {
        id: "girl-snow-proj-thrust",
        src: SCENE_ASSETS.fxProjSnowmanThrust,
        kind: "static",
        targetVisualHeight: 68,
        autoNormalizeBounds: false,
      },
      spin: {
        id: "girl-snow-proj-spin",
        src: SCENE_ASSETS.fxProjSnowmanSpin,
        kind: "static",
        targetVisualHeight: 56,
        autoNormalizeBounds: false,
      },
    },
  },
};

function createDualSheetPack(opts: {
  id: string;
  displayName: string;
  prefix: string;
  cell320H: number;
  assets: {
    idle: string;
    walk: string;
    jump: string;
    doubleJump: string;
    crouch: string;
    knockdown: string;
    atkUppercut: string;
    atkThrust: string;
    atkSpin: string;
  };
  projectiles?: {
    uppercut: string;
    thrust: string;
    spin: string;
  };
}): CharacterSpritePack {
  const atk1H = Math.round(opts.cell320H * 0.98);
  const atk2H = Math.round(opts.cell320H * 1.24);
  const atk3H = Math.round(opts.cell320H * 1.44);
  return {
    id: opts.id,
    displayName: opts.displayName,
    clips: {
      idle: {
        id: `${opts.prefix}-idle`,
        src: opts.assets.idle,
        kind: "sheet",
        frames: 4,
        fps: 4.5,
        targetVisualHeight: 118,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 2,
      },
      idleFallback: {
        id: `${opts.prefix}-idle-static`,
        src: opts.assets.walk,
        kind: "sheet",
        frames: 4,
        targetVisualHeight: 118,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 2,
      },
      walk: {
        id: `${opts.prefix}-walk`,
        src: opts.assets.walk,
        kind: "sheet",
        frames: 4,
        targetVisualHeight: 118,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 2,
      },
      jump: {
        id: `${opts.prefix}-jump`,
        src: opts.assets.jump,
        kind: "static",
        targetVisualHeight: 118,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 6,
      },
      doubleJump: {
        id: `${opts.prefix}-double-jump`,
        src: opts.assets.doubleJump,
        kind: "static",
        targetVisualHeight: 118,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 16,
      },
      crouch: {
        id: `${opts.prefix}-crouch`,
        src: opts.assets.crouch,
        kind: "static",
        targetVisualHeight: 96,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 2,
      },
      knockdown: {
        id: `${opts.prefix}-knockdown`,
        src: opts.assets.knockdown,
        kind: "static",
        targetVisualHeight: 88,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 2,
      },
      dash: {
        id: `${opts.prefix}-dash`,
        src: opts.assets.walk,
        kind: "sheet",
        frames: 4,
        targetVisualHeight: 118,
        fixedDrawHeight: opts.cell320H,
        footOffsetY: 2,
      },
      attackFallback: {
        id: `${opts.prefix}-atk-fallback`,
        src: opts.assets.atkUppercut,
        kind: "sheet",
        frames: 4,
        fps: 14,
        targetVisualHeight: 118,
        fixedDrawHeight: atk1H,
        footOffsetY: 2,
      },
      attacks: {
        uppercut: {
          id: `${opts.prefix}-atk-uppercut`,
          src: opts.assets.atkUppercut,
          kind: "sheet",
          frames: 4,
          fps: 14,
          targetVisualHeight: 118,
          fixedDrawHeight: atk1H,
          footOffsetY: 2,
          loop: false,
        },
        thrust: {
          id: `${opts.prefix}-atk-thrust`,
          src: opts.assets.atkThrust,
          kind: "sheet",
          frames: 4,
          fps: 14,
          targetVisualHeight: 118,
          fixedDrawHeight: atk2H,
          footOffsetY: 2,
          loop: false,
        },
        spin: {
          id: `${opts.prefix}-atk-spin`,
          src: opts.assets.atkSpin,
          kind: "sheet",
          frames: 4,
          fps: 14,
          targetVisualHeight: 118,
          fixedDrawHeight: atk3H,
          footOffsetY: 16,
          loop: false,
        },
      },
      ...(opts.projectiles
        ? {
            projectiles: {
              uppercut: {
                id: `${opts.prefix}-proj-uppercut`,
                src: opts.projectiles.uppercut,
                kind: "static",
                targetVisualHeight: 48,
                autoNormalizeBounds: false,
              },
              thrust: {
                id: `${opts.prefix}-proj-thrust`,
                src: opts.projectiles.thrust,
                kind: "static",
                targetVisualHeight: 68,
                autoNormalizeBounds: false,
              },
              spin: {
                id: `${opts.prefix}-proj-spin`,
                src: opts.projectiles.spin,
                kind: "static",
                targetVisualHeight: 56,
                autoNormalizeBounds: false,
              },
            },
          }
        : {}),
    },
  };
}

const GIRL_VALKYRIE_PACK = createDualSheetPack({
  id: "girl-valkyrie",
  displayName: "聖騎士女武神裝",
  prefix: "girl-valk",
  cell320H: 130,
  assets: {
    idle: SCENE_ASSETS.playerGirlValkyrieIdle,
    walk: SCENE_ASSETS.playerGirlValkyrieWalk,
    jump: SCENE_ASSETS.playerGirlValkyrieJump,
    doubleJump: SCENE_ASSETS.playerGirlValkyrieDoubleJump,
    crouch: SCENE_ASSETS.playerGirlValkyrieCrouch,
    knockdown: SCENE_ASSETS.playerGirlValkyrieKnockdown,
    atkUppercut: SCENE_ASSETS.playerGirlValkyrieAtkUppercut,
    atkThrust: SCENE_ASSETS.playerGirlValkyrieAtkThrust,
    atkSpin: SCENE_ASSETS.playerGirlValkyrieAtkSpin,
  },
  projectiles: {
    uppercut: SCENE_ASSETS.fxProjValkyrieUppercut,
    thrust: SCENE_ASSETS.fxProjValkyrieThrust,
    spin: SCENE_ASSETS.fxProjValkyrieSpin,
  },
});

const GIRL_CALICO_PACK = createDualSheetPack({
  id: "girl-calico",
  displayName: "三花貓耳冬裝",
  prefix: "girl-calico",
  cell320H: 128,
  assets: {
    idle: SCENE_ASSETS.playerGirlCalicoIdle,
    walk: SCENE_ASSETS.playerGirlCalicoWalk,
    jump: SCENE_ASSETS.playerGirlCalicoJump,
    doubleJump: SCENE_ASSETS.playerGirlCalicoDoubleJump,
    crouch: SCENE_ASSETS.playerGirlCalicoCrouch,
    knockdown: SCENE_ASSETS.playerGirlCalicoKnockdown,
    atkUppercut: SCENE_ASSETS.playerGirlCalicoAtkUppercut,
    atkThrust: SCENE_ASSETS.playerGirlCalicoAtkThrust,
    atkSpin: SCENE_ASSETS.playerGirlCalicoAtkSpin,
  },
  projectiles: {
    uppercut: SCENE_ASSETS.fxProjCalicoUppercut,
    thrust: SCENE_ASSETS.fxProjCalicoThrust,
    spin: SCENE_ASSETS.fxProjCalicoSpin,
  },
});

const characterPackRegistry = new Map<string, CharacterSpritePack>([
  [BOY_DEFAULT_PACK.id, BOY_DEFAULT_PACK],
  [GIRL_DEFAULT_PACK.id, GIRL_DEFAULT_PACK],
  [GIRL_CATERPILLAR_PACK.id, GIRL_CATERPILLAR_PACK],
  [GIRL_BLACKCAT_PACK.id, GIRL_BLACKCAT_PACK],
  [GIRL_MUSHROOM_PACK.id, GIRL_MUSHROOM_PACK],
  [GIRL_PAJAMA_PACK.id, GIRL_PAJAMA_PACK],
  [GIRL_SNOWMAN_PACK.id, GIRL_SNOWMAN_PACK],
  [GIRL_VALKYRIE_PACK.id, GIRL_VALKYRIE_PACK],
  [GIRL_CALICO_PACK.id, GIRL_CALICO_PACK],
]);

/**
 * 註冊新角色造型 / 換裝 Sprite Pack，所有 2D 場景皆可直接使用。
 */
export function registerCharacterSpritePack(pack: CharacterSpritePack): void {
  characterPackRegistry.set(pack.id, pack);
}

export function listCharacterSpritePacks(): CharacterSpritePack[] {
  return Array.from(characterPackRegistry.values());
}

export function getCharacterSpritePack(
  gender: PlayerGender,
  overridePackId?: string,
): CharacterSpritePack {
  if (overridePackId) {
    const custom = characterPackRegistry.get(overridePackId);
    if (custom) return custom;
  }
  return gender === "girl" ? GIRL_DEFAULT_PACK : BOY_DEFAULT_PACK;
}

export interface LoadedCharacterSpriteSet {
  pack: CharacterSpritePack;
  idle: LoadedSpriteClip;
  idleFallback: LoadedSpriteClip;
  walk: LoadedSpriteClip;
  jump: LoadedSpriteClip;
  doubleJump: LoadedSpriteClip | null;
  crouch: LoadedSpriteClip | null;
  knockdown: LoadedSpriteClip | null;
  dash: LoadedSpriteClip;
  attackFallback: LoadedSpriteClip;
  attacks: Record<string, LoadedSpriteClip>;
  projectiles: {
    uppercut?: LoadedSpriteClip | undefined;
    thrust?: LoadedSpriteClip | undefined;
    spin?: LoadedSpriteClip | undefined;
  };
}

/**
 * 一次取得並預載整套角色 Sprite Pack（共用快取，跨場景不重複解碼）。
 */
export function loadCharacterSpriteSet(
  pack: CharacterSpritePack,
): LoadedCharacterSpriteSet {
  const { clips } = pack;
  const toPreload: SpriteClipSpec[] = [
    clips.idle,
    clips.idleFallback,
    clips.walk,
    clips.jump,
    clips.attackFallback,
  ];
  if (clips.doubleJump) toPreload.push(clips.doubleJump);
  if (clips.crouch) toPreload.push(clips.crouch);
  if (clips.knockdown) toPreload.push(clips.knockdown);
  if (clips.dash) toPreload.push(clips.dash);
  for (const atk of Object.values(clips.attacks)) {
    toPreload.push(atk);
  }
  if (clips.projectiles) {
    for (const proj of Object.values(clips.projectiles)) {
      if (proj) toPreload.push(proj);
    }
  }

  const loaded = preloadSpriteClips(toPreload);
  const byId = new Map(loaded.map((item) => [item.spec.id, item]));

  const attacks: Record<string, LoadedSpriteClip> = {};
  for (const [style, spec] of Object.entries(clips.attacks)) {
    attacks[style] = byId.get(spec.id)!;
  }

  return {
    pack,
    idle: byId.get(clips.idle.id)!,
    idleFallback: byId.get(clips.idleFallback.id)!,
    walk: byId.get(clips.walk.id)!,
    jump: byId.get(clips.jump.id)!,
    doubleJump: clips.doubleJump ? (byId.get(clips.doubleJump.id) ?? null) : null,
    crouch: clips.crouch ? (byId.get(clips.crouch.id) ?? null) : null,
    knockdown: clips.knockdown ? (byId.get(clips.knockdown.id) ?? null) : null,
    dash: clips.dash ? byId.get(clips.dash.id)! : byId.get(clips.walk.id)!,
    attackFallback: byId.get(clips.attackFallback.id)!,
    attacks,
    projectiles: {
      ...(clips.projectiles?.uppercut
        ? { uppercut: byId.get(clips.projectiles.uppercut.id) }
        : {}),
      ...(clips.projectiles?.thrust
        ? { thrust: byId.get(clips.projectiles.thrust.id) }
        : {}),
      ...(clips.projectiles?.spin
        ? { spin: byId.get(clips.projectiles.spin.id) }
        : {}),
    },
  };
}
