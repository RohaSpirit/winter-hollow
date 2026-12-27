import { useState } from "react";
import {
  CUTSCENE_BADGE_CLASS,
  CUTSCENE_LINE_CLASS,
  CUTSCENE_NEXT_BTN_CLASS,
  CUTSCENE_PREV_BTN_CLASS,
  CUTSCENE_STEP_CLASS,
  CUTSCENE_SUBLINE_CLASS,
  CutsceneDialogueBox,
} from "@/components/CutsceneDialogueBox";
import { SnowfallOverlay } from "@/components/SnowfallOverlay";
import { SCENE_ASSETS } from "@/data/sceneData";
import { audioEngine } from "@/lib/audio";
import { DARK_MOOD_CLASSES, type DialogueMood } from "@/lib/dialogueTheme";
import { CUTSCENE_16_9_SHELL_CLASS } from "@/lib/modalLayout";
import { useCutsceneKeys } from "@/lib/useCutsceneKeys";
import type { PlayerGender } from "@/types";

export type StoryChapterId =
  | "forest"
  | "crossroads"
  | "lake"
  | "grave"
  | "canyon";

interface StorySlide {
  image: string;
  speaker: string;
  mood: DialogueMood;
  line: string;
  subline: string;
}

interface StoryChapterData {
  headerTitle: string;
  slides: StorySlide[];
}

function getStoryChapter(
  chapterId: StoryChapterId,
  gender: PlayerGender,
): StoryChapterData {
  const isBoy = gender === "boy";
  const hero = isBoy ? "提燈少年" : "圍巾少女";

  switch (chapterId) {
    case "forest":
      return {
        headerTitle: "第一章・門外的雪林",
        slides: [
          {
            image: SCENE_ASSETS.storyFootprintsCg,
            speaker: hero,
            mood: "warm",
            line: "推開樹洞木門的瞬間，撲面而來的寒意幾乎讓人忘了屋裡那股肉桂可可的甜香。",
            subline:
              "回頭望去，圓窗裡透出的暖光依然溫柔得像童話——可四周的松林卻安靜得連一隻寒鴉都沒有。",
          },
          {
            image: SCENE_ASSETS.storyFootprintsCg,
            speaker: hero,
            mood: "clue",
            line: "你的視線落在門檻前的深雪上——那裡印著一排排大小不一的腳印。",
            subline:
              "奇怪的是，每一串腳印都只朝著木門裡走去，卻沒有半串腳印曾經走出來過。",
          },
          {
            image: SCENE_ASSETS.forestDay,
            speaker: hero,
            mood: "danger",
            line: isBoy
              ? "「在他遇見我之前……已經有多少迷路的旅人，走進那扇看起來最安全的小門了？」"
              : "「為什麼樹洞裡像是有永遠用不完的木柴與熱可可，外面的世界卻冷得像時間停住一樣？」",
            subline:
              "胸口莫名有些發緊。馬許笑著說「外頭很危險，別走太遠」的語氣，忽然多了一層說不出的重量。",
          },
        ],
      };

    case "crossroads":
      return {
        headerTitle: "第二章・三岔路的雪霧",
        slides: [
          {
            image: SCENE_ASSETS.crossroadsDay,
            speaker: hero,
            mood: "clue",
            line: "穿過濃霧來到三岔路口，一塊被厚雪覆蓋的木路標靜靜指向三個截然不同的方向。",
            subline:
              "左邊是深不見底的雪人峽谷、前方是霧氣瀰漫的冬湖、右邊則是一條幾乎被枯枝掩埋的偏僻小徑。",
          },
          {
            image: SCENE_ASSETS.crossroadsDay,
            speaker: hero,
            mood: "warm",
            line: "樹洞裡的馬許從來沒有提過這些地方——彷彿在他的世界裡，森林只存在到門前幾步之遙。",
            subline:
              "「既然已經走到這裡了，就不能只聽他一個人說的故事。」你踩實雪地，決定先去冬湖與墓園尋找線索。",
          },
        ],
      };

    case "lake":
      return {
        headerTitle: "第三章・靜止的冬湖",
        slides: [
          {
            image: SCENE_ASSETS.lakeDay,
            speaker: hero,
            mood: "clue",
            line: "走近冬湖時，連風聲都像是隔著一層厚厚的玻璃傳來。",
            subline:
              "整座湖面結成了幾乎透明的堅冰，冰層底下還封存著沒來得及腐爛的秋葉與水草。",
          },
          {
            image: SCENE_ASSETS.lakeDay,
            speaker: hero,
            mood: "curse",
            line: isBoy
              ? "「這不是普通的寒冬……四季交替的齒輪，在這裡被強行按停了。」"
              : "「如果時間真的停在了這一天，那只要沒有春天，是不是就沒有人會離開？」",
            subline:
              "冰面倒映著蒼白的天色，也隱約映出你自己的影子——若再這樣待下去，你是否也會變成這場冬日的一部分？",
          },
        ],
      };

    case "grave":
      return {
        headerTitle: "第四章・無名者之墓",
        slides: [
          {
            image: SCENE_ASSETS.graveDay,
            speaker: hero,
            mood: "clue",
            line: "在林間空地的盡頭，一塊沒有刻上任何名字的舊石碑靜靜倚靠在巨樹盤根之間。",
            subline:
              "石碑邊緣被摸得光滑，墓前擺著一束綁好的野果枯花與松果——空氣裡竟飄著一絲淡淡的肉桂可可香。",
          },
          {
            image: SCENE_ASSETS.graveDay,
            speaker: hero,
            mood: "warm",
            line: "「和樹洞裡一模一樣的味道……」你忍不住蹲下身，看著花束旁那串細小的鞋印。",
            subline:
              "有人總會在無人看見的時候來到這棵老樹下，替這位沒有名字的人掃去積雪、留下一束不曾迎來春天的花。",
          },
          {
            image: SCENE_ASSETS.graveDay,
            speaker: hero,
            mood: "curse",
            line: "墓碑後方似乎有微弱的藍光輕輕晃動，像是一個迷路太久、連自己名字都忘記了的靈魂。",
            subline:
              "試著靠近墓碑調查吧——或許他正是解開馬許執念與這場無盡冬天的關鍵。",
          },
        ],
      };

    case "canyon":
      return {
        headerTitle: "第五章・雪人的凝視",
        slides: [
          {
            image: SCENE_ASSETS.canyonDay,
            speaker: hero,
            mood: "danger",
            line: "踏入峽谷的瞬間，數以百計的黑石子眼睛齊刷刷地落在了你的身上。",
            subline:
              "兩側峭壁之間站滿了大大小小的雪人——它們全都面朝著山洞深處，卻沒有一個能再往前跨出一步。",
          },
          {
            image: SCENE_ASSETS.canyonDay,
            speaker: hero,
            mood: "curse",
            line: "你低頭一看，離你最近的那座雪人腳邊，正壓著一張早已褪色的「過冬清單」。",
            subline:
              isBoy
                ? "「原來這就是馬許的『永遠留在冬天』……那些沒能離開的人，最後都成了這座峽谷裡的雪人。」"
                : "「我不能停在這裡，也不想讓馬許一個人繼續守著這座冰冷的墳墓。」",
          },
          {
            image: SCENE_ASSETS.canyonNight,
            speaker: hero,
            mood: "warm",
            line: "峽谷盡頭的山洞入口透出不祥的暗紅與冰藍微光——一切輪迴的源頭，就在裡面。",
            subline:
              "深吸一口氣，握緊手中的線索與記憶，朝著山洞盡頭前進吧。",
          },
        ],
      };
  }
}

interface StoryCutsceneModalProps {
  chapterId: StoryChapterId;
  playerGender: PlayerGender;
  onComplete: () => void;
}

export function StoryCutsceneModal({
  chapterId,
  playerGender,
  onComplete,
}: StoryCutsceneModalProps) {
  const [step, setStep] = useState(0);
  const chapter = getStoryChapter(chapterId, playerGender);
  const slide = chapter.slides[step];
  if (!slide) return null;
  const isLast = step >= chapter.slides.length - 1;

  const handleNext = () => {
    if (isLast) {
      audioEngine.playFindChime(1);
      onComplete();
      return;
    }
    audioEngine.playWoodTap();
    setStep((prev) => prev + 1);
  };

  const handlePrev = () => {
    if (step <= 0) return;
    audioEngine.playWoodTap();
    setStep((prev) => Math.max(0, prev - 1));
  };

  useCutsceneKeys({ onNext: handleNext, onPrev: handlePrev });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={chapter.headerTitle}
      className="fixed inset-0 z-[65] flex items-center justify-center bg-[#060910]/94 p-3 backdrop-blur-sm sm:p-6"
    >
      <div
        className={`relative flex ${CUTSCENE_16_9_SHELL_CLASS} flex-col overflow-hidden rounded-3xl border border-frost/35 bg-[#0b1018] shadow-[0_28px_90px_rgba(0,0,0,0.85)]`}
      >
        <div className="flex items-center justify-between border-b border-white/10 bg-[#131924] px-5 py-2.5 text-parchment">
          <span className="font-serif-story text-xs font-bold tracking-wider text-[#bae6fd] sm:text-sm">
            {chapter.headerTitle}（{step + 1}/{chapter.slides.length}）
          </span>
          <button
            type="button"
            onClick={() => {
              audioEngine.playWoodTap();
              onComplete();
            }}
            className="cursor-pointer rounded-lg border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold text-parchment/85 transition hover:bg-white/20"
          >
            略過劇情
          </button>
        </div>

        <div className="relative aspect-[16/9] w-full shrink-0 overflow-hidden bg-black">
          <img
            src={slide.image}
            alt={chapter.headerTitle}
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <SnowfallOverlay flakeCount={32} className="z-10" />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/30"
          />
        </div>

        <CutsceneDialogueBox>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <span
                  className={`${CUTSCENE_BADGE_CLASS} ${DARK_MOOD_CLASSES[slide.mood]}`}
                >
                  {slide.speaker}
                </span>
                <span className={CUTSCENE_STEP_CLASS}>
                  {step + 1} / {chapter.slides.length}
                </span>
              </div>
              <p className={CUTSCENE_LINE_CLASS}>{slide.line}</p>
              <p className={CUTSCENE_SUBLINE_CLASS}>{slide.subline}</p>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              {step > 0 && (
                <button
                  type="button"
                  onClick={handlePrev}
                  className={CUTSCENE_PREV_BTN_CLASS}
                >
                  ← 上一句
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className={CUTSCENE_NEXT_BTN_CLASS}
              >
                {isLast ? "繼續探索 →" : "下一句 (Space) →"}
              </button>
            </div>
          </div>
        </CutsceneDialogueBox>
      </div>
    </div>
  );
}
