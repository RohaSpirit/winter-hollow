export interface TownQuestState {
  talkedBaron: boolean;
  talkedMarketWitness: boolean;
  talkedSquareWitness: boolean;
  talkedSimon: boolean;
  swordsmanDueled: boolean;
  outerHuntedCount: number;
  nightDefendedCount: number;
  talkedPostman: boolean;
  talkedHealerAfterPostman: boolean;
  talkedBoyAfterPostman: boolean;
}

export const INITIAL_TOWN_QUEST_STATE: TownQuestState = {
  talkedBaron: false,
  talkedMarketWitness: false,
  talkedSquareWitness: false,
  talkedSimon: false,
  swordsmanDueled: false,
  outerHuntedCount: 0,
  nightDefendedCount: 0,
  talkedPostman: false,
  talkedHealerAfterPostman: false,
  talkedBoyAfterPostman: false,
};

export const OUTER_HUNT_TARGET = 4;
export const NIGHT_DEFENSE_TARGET = 3;

export function getTownMainQuestSummary(q: TownQuestState): {
  stepLabel: string;
  detail: string;
  completed: boolean;
} {
  if (q.swordsmanDueled) {
    return {
      stepLabel: "主線完成：雪與劍的和解",
      detail: "已與「負罪之劍・凱」決鬥並使其收劍守夜（獲得：冰紋斷鞘的誓約）",
      completed: true,
    };
  }
  if (q.talkedSimon) {
    return {
      stepLabel: "主線 4/4：殘鐘下的對決",
      detail: "前往「殘鐘祈願所」與沉默的劍士交談並進行決鬥（不取其性命）",
      completed: false,
    };
  }
  if (q.talkedMarketWitness && q.talkedSquareWitness) {
    return {
      stepLabel: "主線 3/4：紅手套的託付",
      detail: "前往「殘鐘祈願所」向含淚的父親・賽門打聽碎鐘下的真相",
      completed: false,
    };
  }
  if (q.talkedBaron) {
    const done =
      (q.talkedMarketWitness ? 1 : 0) + (q.talkedSquareWitness ? 1 : 0);
    return {
      stepLabel: `主線 2/4：追查昔日證言 (${done}/2)`,
      detail: "在「舊市集街」與「鐘樓廣場」詢問村民，拼湊馬羅被驅逐的經過",
      completed: false,
    };
  }
  return {
    stepLabel: "主線 1/4：霜鐘村的異變",
    detail: "在「霜鐘村・村口」與守門老獵人・巴倫交談",
    completed: false,
  };
}

export interface TownSideQuestSummary {
  id: string;
  title: string;
  progressText: string;
  completed: boolean;
}

export function getTownSideQuestSummaries(
  q: TownQuestState,
): TownSideQuestSummary[] {
  const outerDone = q.outerHuntedCount >= OUTER_HUNT_TARGET;
  const nightDone = q.nightDefendedCount >= NIGHT_DEFENSE_TARGET;
  const letterStep =
    (q.talkedPostman ? 1 : 0) +
    (q.talkedHealerAfterPostman ? 1 : 0) +
    (q.talkedBoyAfterPostman ? 1 : 0);
  const letterDone = letterStep >= 3;

  return [
    {
      id: "sq-outer-hunt",
      title: "支線・雪林清道夫（外圍狩獵）",
      progressText: outerDone
        ? "已完成（擊退外圍魔物）"
        : `於松林外徑／三岔前哨擊退魔物 (${Math.min(OUTER_HUNT_TARGET, q.outerHuntedCount)}/${OUTER_HUNT_TARGET})`,
      completed: outerDone,
    },
    {
      id: "sq-night-defense",
      title: "支線・守夜燈火（夜晚保衛戰）",
      progressText: nightDone
        ? "已完成（守住村鎮夜晚）"
        : `夜晚於村口／城尾擊退未至者或鬼燈 (${Math.min(NIGHT_DEFENSE_TARGET, q.nightDefendedCount)}/${NIGHT_DEFENSE_TARGET})`,
      completed: nightDone,
    },
    {
      id: "sq-hope-letter",
      title: "支線・未寄出的希望之信",
      progressText: letterDone
        ? "已完成（傳達了馬許的信）"
        : q.talkedPostman
          ? `向村中女療師・蕾娜與男孩・小迪傳話 (${letterStep}/3)`
          : "於「舊市集街」與雪村郵差・韋恩交談",
      completed: letterDone,
    },
  ];
}
