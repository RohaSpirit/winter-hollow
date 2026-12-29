export interface TownQuestState {
  talkedBaron: boolean;
  gateRaidCleared: boolean;
  tailKaiWitnessed: boolean;
  talkedMarketWitness: boolean;
  talkedSquareWitness: boolean;
  talkedSimon: boolean;
  swordsmanDueled: boolean;
  outerHuntedCount: number;
  nightDefendedCount: number;
  talkedPostman: boolean;
  talkedHealerAfterPostman: boolean;
  talkedBoyAfterPostman: boolean;
  letterStepMask: number; // bit 0: Martha, bit 1: Irene, bit 2: Roland
  herbsMask: number; // 3 bits in fc-1
  healerQuestDone: boolean;
  bakeryDone: boolean;
  targetPracticeDone: boolean;
  antiqueQuizDone: boolean;
  candlesLitMask: number; // 3 bits in fc-village-shrine
  warriorQuestDone: boolean;
  bellCluesDone: boolean;
  tavernCardWins?: number;
}

export const INITIAL_TOWN_QUEST_STATE: TownQuestState = {
  talkedBaron: false,
  gateRaidCleared: false,
  tailKaiWitnessed: false,
  talkedMarketWitness: false,
  talkedSquareWitness: false,
  talkedSimon: false,
  swordsmanDueled: false,
  outerHuntedCount: 0,
  nightDefendedCount: 0,
  talkedPostman: false,
  talkedHealerAfterPostman: false,
  talkedBoyAfterPostman: false,
  letterStepMask: 0,
  herbsMask: 0,
  healerQuestDone: false,
  bakeryDone: false,
  targetPracticeDone: false,
  antiqueQuizDone: false,
  candlesLitMask: 0,
  warriorQuestDone: false,
  bellCluesDone: false,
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
      detail: "已與「負罪之劍・凱」決鬥並使其解封城尾結界，可前往雪林三岔路",
      completed: true,
    };
  }
  if (q.talkedSimon && q.tailKaiWitnessed) {
    return {
      stepLabel: "主線 5/5：殘鐘下的對決",
      detail: "前往「殘鐘祈願所」與負罪之劍・凱進行「不殺之約」決鬥以解封城尾",
      completed: false,
    };
  }
  if (q.talkedMarketWitness && q.talkedSquareWitness && q.tailKaiWitnessed) {
    return {
      stepLabel: "主線 4/5：紅手套的託付",
      detail: "前往「殘鐘祈願所」向含淚的父親・賽門打聽碎鐘下的真相",
      completed: false,
    };
  }
  if (q.gateRaidCleared && !q.tailKaiWitnessed) {
    return {
      stepLabel: "主線 2/5：支援北境城尾！",
      detail: "村頭已守住！快穿越村莊趕往「北境城尾」支援守夜人羅蘭",
      completed: false,
    };
  }
  if (q.talkedBaron && !q.gateRaidCleared) {
    return {
      stepLabel: "主線 1/5：村頭夜襲守衛戰！",
      detail: "擊退湧入村口的所有未至者，守住霜鐘村大門",
      completed: false,
    };
  }
  if (q.tailKaiWitnessed) {
    const done =
      (q.talkedMarketWitness ? 1 : 0) + (q.talkedSquareWitness ? 1 : 0);
    return {
      stepLabel: `主線 3/5：追查昔日證言 (${done}/2)`,
      detail: "在「舊市集街」與「鐘樓廣場」詢問村民，拼湊馬羅被驅逐的經過",
      completed: false,
    };
  }
  return {
    stepLabel: "主線 1/5：霜鐘村的異變",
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
  const letterCount =
    ((q.letterStepMask & 1) ? 1 : 0) +
    ((q.letterStepMask & 2) ? 1 : 0) +
    ((q.letterStepMask & 4) ? 1 : 0);
  const letterDone = letterCount >= 3;
  const herbsCount =
    ((q.herbsMask & 1) ? 1 : 0) +
    ((q.herbsMask & 2) ? 1 : 0) +
    ((q.herbsMask & 4) ? 1 : 0);
  const candlesCount =
    ((q.candlesLitMask & 1) ? 1 : 0) +
    ((q.candlesLitMask & 2) ? 1 : 0) +
    ((q.candlesLitMask & 4) ? 1 : 0);
  const candlesDone = candlesCount >= 3;
  const warriorDone = q.warriorQuestDone || q.outerHuntedCount >= 2;

  return [
    {
      id: "sq-outer-hunt",
      title: "巴倫・雪林清道夫",
      progressText: outerDone
        ? "已完成（擊退外圍魔物）"
        : `於松林外徑／三岔前哨擊退魔物 (${Math.min(OUTER_HUNT_TARGET, q.outerHuntedCount)}/${OUTER_HUNT_TARGET})`,
      completed: outerDone,
    },
    {
      id: "sq-night-defense",
      title: "羅蘭・守夜燈火",
      progressText: nightDone
        ? "已完成（北境火盆已點亮）"
        : `夜晚於村口／城尾擊退未至者或鬼燈 (${Math.min(NIGHT_DEFENSE_TARGET, q.nightDefendedCount)}/${NIGHT_DEFENSE_TARGET})`,
      completed: nightDone,
    },
    {
      id: "sq-hope-letter",
      title: "韋恩・限時緊急送信",
      progressText: letterDone
        ? "已完成（家書全數送達）"
        : q.talkedPostman
          ? `送達瑪莎奶奶、艾琳與羅蘭 (${letterCount}/3)`
          : "於「舊市集街」與雪村郵差・韋恩接取",
      completed: letterDone,
    },
    {
      id: "sq-bakery",
      title: "瑪莎奶奶・爐火烤麵包",
      progressText: q.bakeryDone
        ? "已完成（暖心麥香麵包出爐）"
        : "於「鐘樓廣場」找瑪莎奶奶挑戰烤麵包",
      completed: q.bakeryDone,
    },
    {
      id: "sq-targets",
      title: "小迪・冰雪打靶練習",
      progressText: q.targetPracticeDone
        ? "已完成（神準擊破 5 個雪靶）"
        : "於「鐘樓廣場」找冬日男孩・小迪挑戰",
      completed: q.targetPracticeDone,
    },
    {
      id: "sq-antique",
      title: "格雷・七曜古物鑑定",
      progressText: q.antiqueQuizDone
        ? "已完成（識破真品七光徽章）"
        : "於「舊市集街」找商販・格雷鑑定古物",
      completed: q.antiqueQuizDone,
    },
    {
      id: "sq-herbs",
      title: "蕾娜・寒霜冰藍雪蓮",
      progressText: q.healerQuestDone
        ? "已完成（解鎖免費全滿治療）"
        : `於「迷霧松林外徑」採集雪蓮 (${herbsCount}/3) 交給蕾娜`,
      completed: q.healerQuestDone,
    },
    {
      id: "sq-candles",
      title: "艾琳・點亮祈願燭火",
      progressText: candlesDone
        ? "已完成（殘鐘下燭火重燃）"
        : `於「殘鐘祈願所」點亮象牙冰燭 (${candlesCount}/3)`,
      completed: candlesDone,
    },
    {
      id: "sq-warrior",
      title: "加爾・斷劍的執念",
      progressText: warriorDone
        ? "已完成（重拾戰士勇氣）"
        : "於村外擊敗 2 隻魔物後向市集加爾回報",
      completed: warriorDone,
    },
    {
      id: "sq-bell",
      title: "希兒・午夜十二點鐘聲",
      progressText: q.bellCluesDone
        ? "已完成（揭露永夜停擺真相）"
        : "於「鐘樓廣場」與希兒對話探索鐘聲秘密",
      completed: q.bellCluesDone,
    },
    {
      id: "sq-tavern-cards",
      title: "霜鐘酒館・曜雪弈對決",
      progressText:
        (q.tavernCardWins ?? 0) > 0
          ? `已獲勝 ${q.tavernCardWins} 局（七曜牌藝精進中）`
          : "於「舊市集街」旅店門口進入霜鐘酒館挑戰《曜雪弈》",
      completed: (q.tavernCardWins ?? 0) > 0,
    },
  ];
}
