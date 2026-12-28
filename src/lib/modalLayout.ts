/**
 * Shared responsive container sizing tokens so cutscenes, boss battles,
 * minigames, and ending modals maintain consistent proportions across the game.
 */

/** 16:9 widescreen cutscene / guardian battle / wide minigame shell */
export const CUTSCENE_16_9_SHELL_CLASS =
  "w-full max-w-[min(96vw,max(300px,calc((100dvh-14.5rem)*16/9)))]";

/** 4:3 boss battle arena shell (leaves room for top HUD and bottom controls) */
export const BATTLE_4_3_SHELL_CLASS =
  "w-full max-w-[min(96vw,max(300px,calc((100dvh-8.5rem)*4/3)))]";

/** 3:2 map modal shell (leaves room for header and legend footer) */
export const MAP_3_2_SHELL_CLASS =
  "w-full max-w-[min(96vw,max(300px,calc((100dvh-11rem)*3/2)))]";

/** Unified width for all story card and ending modals */
export const STORY_ENDING_MODAL_CLASS = "w-full max-w-4xl";
