import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Layers,
  Music,
  Sparkles,
  X
} from "lucide-react";
import type {
  Book,
  SeasonalSong,
  StudentAlphabetProgress,
  StudentGrammarState,
  StudentLifeBasicsProgress,
  StudentPhonicsState,
  StudentSongProgress,
  StudentUser,
  StudentVocabState
} from "../types";
import { ALPHABET_ISLANDS } from "../data/alphabetCurriculum";
import { getStudentCurrentWeek } from "../utils/bookHelpers";
import { GRAMMAR_STAGES } from "../data/grammarCurriculum";
import { getPhonicsStep, isPhonicsDecodableBookId } from "../data/phonicsKindergarten";
import { getSeasonVisualMeta, pickRecommendedSongForStudent } from "../utils/songHelpers";
import { BookCover } from "./BookCover";
import {
  SeasonalCardAmbient,
  SeasonalPopoAvatar,
  SeasonalTopCap
} from "./song/SeasonalDecorations";

const TREASURE_STAGES = [
  {
    week: 1,
    name: "산호초 얕은 바다",
    img: "/assets/stage-coral-3d.jpg",
    xPct: 13,
    yPct: 28,
    popoLeft: "13%",
    popoTop: "14%"
  },
  {
    week: 2,
    name: "반짝이는 해류 길",
    img: "/assets/stage-current-3d.jpg",
    xPct: 38,
    yPct: 72,
    popoLeft: "38%",
    popoTop: "56%"
  },
  {
    week: 3,
    name: "포포의 비밀 동굴",
    img: "/assets/stage-cave-3d.jpg",
    xPct: 63,
    yPct: 28,
    popoLeft: "63%",
    popoTop: "14%"
  },
  {
    week: 4,
    name: "진주 보물섬",
    img: "/assets/stage-island-3d.jpg",
    xPct: 87,
    yPct: 72,
    popoLeft: "87%",
    popoTop: "56%"
  }
];

const WEEK_SHORT_TITLE: Record<1 | 2 | 3 | 4, string> = {
  1: "한 단어씩 읽기",
  2: "의미 단위 끊어 읽기",
  3: "문장 단위로 말하기",
  4: "스토리 마스터"
};

function getKstTodayDateString(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Seoul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

interface StudentHomeProps {
  user: StudentUser;
  book?: Book;
  seasonalSongs?: SeasonalSong[];
  onStartWeek: (weekNum: 1 | 2 | 3 | 4) => void;
  onOpenVocab: () => void;
  onOpenAgeTrack: (mode?: "phonics" | "grammar") => void;
  onOpenSeasonalSong?: (songId?: string) => void;
  onOpenAlphabet?: () => void;
  onOpenLifeBasics?: () => void;
  onOpenSettings?: () => void;
}

const PopoCompleteStamp: React.FC = () => (
  <div
    aria-label="탐험 완료!"
    className="absolute inset-0 z-20 flex items-center justify-center bg-white/15 backdrop-blur-[2px] cursor-not-allowed select-none"
  >
    <div className="animate-popo-stamp w-44 h-44 rounded-full border-[4px] border-double border-sky-700/85 bg-white/80 backdrop-blur-md shadow-xl ring-4 ring-white/65 flex flex-col items-center justify-center gap-1.5">
      <img
        src="/assets/popo-3d.jpg"
        alt="포포 도장"
        className="w-20 h-20 rounded-full object-cover border-2 border-sky-500 shadow-sm"
      />
      <span className="text-lg font-black tracking-tight text-sky-900 leading-none">
        탐험 완료!
      </span>
      <span className="text-[10px] font-extrabold tracking-widest text-sky-700/85 uppercase">
        BADA CLEAR
      </span>
    </div>
  </div>
);

export const StudentHome: React.FC<StudentHomeProps> = ({
  user,
  book,
  seasonalSongs = [],
  onStartWeek,
  onOpenVocab,
  onOpenAgeTrack,
  onOpenSeasonalSong,
  onOpenAlphabet,
  onOpenLifeBasics,
  onOpenSettings
}) => {
  const activeWk = getStudentCurrentWeek(user);
  const activeWeekProg = Number(user[`progress_w${activeWk}` as keyof StudentUser] || 0);
  const completedDays = Math.min(5, Math.round(activeWeekProg / 20));
  const todayKst = getKstTodayDateString();

  const todayBookDone = Object.entries(user.daily_study_dates || {}).some(
    ([k, v]) => /^w[1-4]$/.test(k) && v === todayKst
  );
  const todayAgeDone = user.daily_study_dates?.age_track === todayKst;

  const totalPearls = Math.round(
    (((user.progress_w1 || 0) +
      (user.progress_w2 || 0) +
      (user.progress_w3 || 0) +
      (user.progress_w4 || 0)) /
      400) *
    12
  );

  const [vocabState, setVocabState] = useState<StudentVocabState | null>(null);
  const [songProgressMap, setSongProgressMap] = useState<Record<string, StudentSongProgress>>({});
  const [grammarState, setGrammarState] = useState<StudentGrammarState | null>(null);
  const [phonicsState, setPhonicsState] = useState<StudentPhonicsState | null>(null);
  const [alphabetProgress, setAlphabetProgress] = useState<StudentAlphabetProgress | null>(null);
  const [lifeBasicsProgress, setLifeBasicsProgress] = useState<StudentLifeBasicsProgress | null>(null);
  const [showTreasureModal, setShowTreasureModal] = useState(false);
  const [animPearls, setAnimPearls] = useState(0);

  useEffect(() => {
    let active = true;
    const loadVocab = async () => {
      try {
        const res = await fetch(`/api/vocab/state?userId=${encodeURIComponent(user.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          const { ok: _ok, ...rest } = data;
          setVocabState(rest as StudentVocabState);
        }
      } catch {
        // ignore network hiccup on home badge fetch
      }
    };
    const loadSongs = async () => {
      try {
        const res = await fetch(`/api/songs/progress?userId=${encodeURIComponent(user.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok && Array.isArray(data.progress)) {
          const map: Record<string, StudentSongProgress> = {};
          for (const p of data.progress as StudentSongProgress[]) {
            map[p.song_id] = p;
          }
          setSongProgressMap(map);
        }
      } catch {
        // ignore
      }
    };
    const loadGrammar = async () => {
      try {
        const res = await fetch(
          `/api/grammar/state?userId=${encodeURIComponent(user.id)}&bookId=${encodeURIComponent(
            book?.id || user.current_book_id || ""
          )}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          setGrammarState({
            progress: data.progress,
            todayKst: data.todayKst,
            warmupDoneToday: data.warmupDoneToday,
            lessonDoneToday: data.lessonDoneToday,
            stageBossReady: Boolean(data.stageBossReady),
            currentUnitDay: Number(data.currentUnitDay || 1) as 1 | 2 | 3,
            bookGrammar: data.bookGrammar
          });
        }
      } catch {
        // ignore
      }
    };
    const loadPhonics = async () => {
      try {
        const res = await fetch(`/api/phonics/state?userId=${encodeURIComponent(user.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok) {
          const { ok: _ok, ...rest } = data;
          setPhonicsState(rest as StudentPhonicsState);
        }
      } catch {
        // ignore
      }
    };
    const loadAlphabet = async () => {
      if (!user.alphabet_enabled) {
        if (active) setAlphabetProgress(null);
        return;
      }
      try {
        const res = await fetch(`/api/alphabet/progress?userId=${encodeURIComponent(user.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok && data.progress) {
          setAlphabetProgress(data.progress as StudentAlphabetProgress);
        }
      } catch {
        // ignore
      }
    };
    const loadLifeBasics = async () => {
      try {
        const res = await fetch(`/api/life-basics/progress?userId=${encodeURIComponent(user.id)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (active && data.ok && data.progress) {
          setLifeBasicsProgress(data.progress as StudentLifeBasicsProgress);
        }
      } catch {
        // ignore
      }
    };
    void loadVocab();
    void loadSongs();
    void loadGrammar();
    void loadPhonics();
    void loadAlphabet();
    void loadLifeBasics();
    return () => {
      active = false;
    };
  }, [user.id, book?.id, user.current_book_id, user.alphabet_enabled]);

  useEffect(() => {
    if (!showTreasureModal) return;
    setAnimPearls(0);
    if (totalPearls <= 0) return;
    let cur = 0;
    const timer = window.setInterval(() => {
      cur += 1;
      setAnimPearls(cur);
      if (cur >= totalPearls) {
        window.clearInterval(timer);
      }
    }, 240);
    return () => window.clearInterval(timer);
  }, [showTreasureModal, totalPearls]);

  const popoStageIdx =
    animPearls <= 0 ? 0 : Math.min(3, Math.floor((animPearls - 1) / 3));

  const grammarStageNum = grammarState?.progress.current_stage || 1;
  const grammarStageMeta =
    GRAMMAR_STAGES.find((s) => s.stage === grammarStageNum) || GRAMMAR_STAGES[0];
  const initialIsPhonicsHint =
    isPhonicsDecodableBookId(book?.id) ||
    isPhonicsDecodableBookId(user.current_book_id) ||
    Number(user.age || 0) <= 7 ||
    /유치|7세|6세|미취학|Pre-Level/i.test(`${user.grade_label || ""} ${user.level || ""}`);
  const phonicsTrackMode = phonicsState
    ? phonicsState.progress.track_mode
    : initialIsPhonicsHint
      ? "phonics"
      : "grammar";
  const isSightWordsTrack = phonicsTrackMode === "sight_words";
  const isPhonicsTrack = phonicsTrackMode === "phonics" || isSightWordsTrack;
  const phonicsStepNum = phonicsState?.progress.current_step || 1;
  const phonicsBookIdx = phonicsState?.progress.current_book_idx || 1;
  const phonicsStepMeta = getPhonicsStep(phonicsStepNum);
  const dolchSummary = phonicsState?.dolchSummary;
  const activeDolchCatMeta = dolchSummary?.categories.find(
    (c) => c.key === dolchSummary.currentCategory
  );
  const phonicsBookMatch = /^ph_s([1-4])_b([1-3])$/.exec(book?.id || "");
  const effectiveTodayAgeDone = todayAgeDone || Boolean(phonicsState?.dailyDoneToday);

  const currentVocabStage = vocabState?.progress.current_stage || 1;
  const s1Unit = vocabState?.units.stage1.find(
    (u) => u.unit_key === vocabState.progress.current_unit_key
  );
  const s2Unit = vocabState?.units.stage2.find(
    (u) => u.id === vocabState.progress.current_s2_unit
  );
  const s3Unit = vocabState?.units.stage3.find(
    (u) => u.id === vocabState.progress.current_s3_unit
  );
  const todayVocabDone = Boolean(vocabState?.todayDailyQuizDone);
  const vocabNeedsPronunciation = Boolean(
    vocabState?.todayQuizAttempted && !vocabState?.todayPronunciationDone
  );
  const nextPronunciationIsSpeak = vocabState?.nextPronunciationMode === "day2_speak";
  const monthReady = Boolean(vocabState?.monthReady);
  const daysElapsed = vocabState?.daysElapsed || 0;
  const monthProgressPct = Math.min(100, Math.round((daysElapsed / 30) * 100));

  const completedMissionCount = [todayBookDone, todayVocabDone, effectiveTodayAgeDone].filter(Boolean).length;

  const storybookStepNum = isPhonicsTrack ? "02" : "01";
  const vocabStepNum = isPhonicsTrack ? "03" : "02";

  const storybookCard = !book ? (
    <section className="card-clear-glass rounded-3xl p-6 flex flex-col justify-between gap-5 overflow-hidden">
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/55 border border-white/80 text-slate-800 text-xs font-extrabold">
            <BookOpen className="w-3.5 h-3.5 text-sky-700" />
            {storybookStepNum} · 오늘의 원서
          </span>
        </div>
        <div className="rounded-2xl bg-white/40 border border-white/75 p-5 text-center space-y-1.5">
          <p className="text-sm font-bold text-slate-800">선택된 원서가 없습니다</p>
          <p className="text-xs text-slate-500">
            {user.account_type === "personal"
              ? "설정에서 학습할 원서를 고를 수 있어요."
              : "선생님이 원서를 배정하면 여기에 표시됩니다."}
          </p>
        </div>
      </div>

      {user.account_type === "personal" && onOpenSettings ? (
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full py-3.5 px-5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          원서 고르기
          <ArrowRight className="w-4 h-4" />
        </button>
      ) : (
        <button
          type="button"
          disabled
          className="w-full py-3.5 px-5 rounded-2xl btn-clear-glass opacity-65 text-sm font-bold cursor-not-allowed"
        >
          선생님 배정 대기 중
        </button>
      )}
    </section>
  ) : (
    <section className="card-clear-glass rounded-3xl p-6 flex flex-col justify-between gap-5 overflow-hidden">
      {todayBookDone && <PopoCompleteStamp />}

      <div className={`space-y-4 ${todayBookDone ? "opacity-45 pointer-events-none select-none" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/55 border border-white/80 text-slate-800 text-xs font-extrabold">
            <BookOpen className="w-3.5 h-3.5 text-sky-700" />
            {storybookStepNum} · 오늘의 원서
          </span>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/45 border border-white/75 text-slate-700 text-xs font-bold">
            {todayBookDone ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-700" />
                탐험 완료!
              </>
            ) : (
              `${activeWk}주차 · ${completedDays}/5일`
            )}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="shrink-0">
            <BookCover
              book={book}
              size="sm"
              onClick={todayBookDone ? undefined : () => onStartWeek(activeWk)}
            />
          </div>
          <div className="min-w-0 space-y-2">
            <div>
              <div className="text-xs font-bold text-cyan-800">
                {phonicsBookMatch || isPhonicsDecodableBookId(book.id)
                  ? `파닉스 Step ${phonicsBookMatch?.[1] || phonicsStepNum} · ${phonicsBookMatch?.[2] || phonicsBookIdx}권 · ${activeWk}주차`
                  : `${activeWk}주차 · ${WEEK_SHORT_TITLE[activeWk]}`}
              </div>
              <h3 className="storybook-font text-base font-black text-slate-900 truncate">
                {book.title}
              </h3>
            </div>
            <div className="flex items-center gap-1.5" aria-label={`5일 중 ${completedDays}일 완료`}>
              {[0, 1, 2, 3, 4].map((dot) => (
                <span
                  key={dot}
                  className={`w-3.5 h-3.5 rounded-full border transition ${dot < completedDays
                    ? "bg-sky-400 border-sky-500 shadow-xs"
                    : "bg-white/45 border-white/80"
                    }`}
                />
              ))}
              <span className="ml-1 text-[11px] font-bold text-slate-600">
                {completedDays}/5일
              </span>
            </div>
          </div>
        </div>
      </div>

      {todayBookDone ? (
        <button
          type="button"
          disabled
          className="w-full py-3.5 px-5 rounded-2xl btn-clear-glass opacity-65 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-not-allowed"
        >
          <CheckCircle2 className="w-5 h-5" />
          탐험 완료!
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onStartWeek(activeWk)}
          className="w-full py-3.5 px-5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center justify-center gap-2"
        >
          원서 펼치기
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </section>
  );

  const vocabCard = (
    <section className="card-clear-glass rounded-3xl p-6 flex flex-col justify-between gap-5 overflow-hidden">
      {todayVocabDone && <PopoCompleteStamp />}

      <div className={`space-y-4 ${todayVocabDone ? "opacity-45 pointer-events-none select-none" : ""}`}>
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/55 border border-white/80 text-slate-800 text-xs font-extrabold">
            <Award className="w-3.5 h-3.5 text-amber-700" />
            {vocabStepNum} · 영단어 학습
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${monthReady && !todayVocabDone
              ? "bg-amber-100/80 text-amber-900 border border-amber-200"
              : "bg-white/45 border border-white/75 text-slate-700"
              }`}
          >
            {todayVocabDone ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-700" />
                탐험 완료!
              </>
            ) : vocabNeedsPronunciation ? (
              "발음 마무리 남음"
            ) : monthReady ? (
              "월말 점검 가능"
            ) : (
              `D+${daysElapsed + 1} · 30일`
            )}
          </span>
        </div>

        <div className="rounded-2xl bg-white/40 border border-white/75 backdrop-blur-sm p-4 flex items-center gap-4">
          {currentVocabStage === 1 ? (
            <>
              <div className="w-16 h-16 rounded-2xl surface-water-glass border border-sky-300 flex items-center justify-center shrink-0">
                <span className="storybook-font text-3xl font-black text-sky-900">
                  {s1Unit?.unit_key || "A"}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-xs font-bold text-sky-800">
                  1단계 · 알파벳 순서 {s1Unit ? `(${s1Unit.word_count}단어)` : ""}
                </div>
                <div className="text-sm font-extrabold text-slate-900 truncate">
                  {s1Unit?.title_kr || "A 단어 · 첫소리"}
                </div>
                <div className="w-full h-2 rounded-full bg-white/55 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-sky-500 transition-all"
                    style={{ width: `${Math.max(8, monthProgressPct)}%` }}
                  />
                </div>
              </div>
            </>
          ) : currentVocabStage === 2 ? (
            <>
              <div className="px-3.5 py-3 rounded-2xl bg-rose-50/80 border border-rose-200 shrink-0">
                <span className="storybook-font text-2xl font-black text-slate-900">
                  tr
                  <span className="text-rose-600 underline decoration-rose-400">ai</span>
                  n
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold text-rose-600">2단계 · 파닉스</div>
                <div className="text-sm font-extrabold text-slate-900 truncate">
                  {s2Unit?.title_kr || "장모음 A · ai / ay"}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="px-3 py-3 rounded-2xl bg-white/55 border border-white/80 shrink-0 text-center">
                <span className="storybook-font text-lg font-black text-rose-600">un-</span>
                <span className="mx-1 text-slate-400 font-bold">+</span>
                <span className="storybook-font text-lg font-black text-slate-900">happy</span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold text-sky-800">3단계 · 접두·접미사</div>
                <div className="text-sm font-extrabold text-slate-900 truncate">
                  {s3Unit?.title_kr || "접두어 un- (반대)"}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {todayVocabDone ? (
        <button
          type="button"
          disabled
          className="w-full py-3.5 px-5 rounded-2xl btn-clear-glass opacity-65 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-not-allowed"
        >
          <CheckCircle2 className="w-5 h-5" />
          탐험 완료!
        </button>
      ) : (
        <button
          type="button"
          onClick={onOpenVocab}
          className="w-full py-3.5 px-5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center justify-center gap-2"
        >
          {vocabNeedsPronunciation
            ? nextPronunciationIsSpeak
              ? "직접 발음(Day 2) 마무리하기"
              : "헷갈리는 발음 마무리하기"
            : "단어 시작하기"}
          <ArrowRight className="w-4 h-4" />
        </button>
      )}
    </section>
  );

  const ageTrackCard = (
    <section className="card-clear-glass rounded-3xl p-6 flex flex-col justify-between gap-5 overflow-hidden">
      {effectiveTodayAgeDone && <PopoCompleteStamp />}

      {isPhonicsTrack ? (
        <>
          <div className={`space-y-4 ${effectiveTodayAgeDone ? "opacity-45 pointer-events-none select-none" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-slate-800 text-xs font-extrabold">
                <Sparkles className="w-3.5 h-3.5 text-sky-700" />
                {isSightWordsTrack ? "01 · 사이트워드 마스터" : "01 · 파닉스 & 사이트워드"}
              </span>
              <span className="text-slate-600 text-xs font-bold tabular-nums">
                {effectiveTodayAgeDone
                  ? "완료"
                  : isSightWordsTrack
                    ? `${dolchSummary?.masteredCount ?? 0}/${dolchSummary?.total ?? 315}`
                    : `Step ${phonicsStepNum} · ${phonicsBookIdx}권`}
              </span>
            </div>

            <div className="rounded-2xl bg-white/50 border border-[#e5dcc9] p-4 flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl surface-water-glass border border-sky-300 flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] font-black text-sky-700">
                  {isSightWordsTrack ? "STAGE" : "STEP"}
                </span>
                <span className="storybook-font text-2xl font-black text-sky-900 leading-none">
                  {isSightWordsTrack ? activeDolchCatMeta?.tierOrder ?? 1 : phonicsStepNum}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold text-sky-800">
                  {isSightWordsTrack
                    ? `${dolchSummary?.passedCategoryCount ?? 0}/6 단계 통과`
                    : `사이트워드 ${phonicsState?.summary.masteredCount ?? 0}/${phonicsState?.summary.totalSightWords ?? 47}`}
                </div>
                <div className="text-sm font-extrabold text-slate-900 truncate">
                  {isSightWordsTrack
                    ? activeDolchCatMeta?.labelKr || "1단계 · 기초"
                    : phonicsStepMeta.titleKr}
                </div>
              </div>
            </div>
          </div>

          {effectiveTodayAgeDone ? (
            <button
              type="button"
              disabled
              className="w-full py-3.5 px-5 rounded-2xl btn-clear-glass opacity-65 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <CheckCircle2 className="w-5 h-5" />
              완료
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAgeTrack("phonics")}
              className="w-full py-3.5 px-5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center justify-center gap-2"
            >
              {isSightWordsTrack ? "사이트워드 시작" : "파닉스 놀이 시작"}
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </>
      ) : (
        <>
          <div className={`space-y-4 ${effectiveTodayAgeDone ? "opacity-45 pointer-events-none select-none" : ""}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/55 border border-white/80 text-slate-800 text-xs font-extrabold">
                <Layers className="w-3.5 h-3.5 text-emerald-700" />
                03 · 문장·문법 탐험
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/55 border border-white/80 text-slate-700 text-xs font-bold">
                {effectiveTodayAgeDone ? "탐험 완료" : `Stage ${grammarStageNum}`}
              </span>
            </div>

            <div className="rounded-2xl bg-white/40 border border-white/75 backdrop-blur-sm p-4 flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl surface-water-glass border border-sky-300 flex flex-col items-center justify-center shrink-0">
                <span className="text-[10px] font-black text-sky-700">STAGE</span>
                <span className="storybook-font text-2xl font-black text-sky-900 leading-none">
                  {grammarStageNum}
                </span>
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs font-bold text-sky-800">
                  {user.level} · Stage {grammarStageNum}
                </div>
                <div className="text-sm font-extrabold text-slate-900 truncate">
                  {grammarStageMeta.titleKr}
                </div>
              </div>
            </div>
          </div>

          {effectiveTodayAgeDone ? (
            <button
              type="button"
              disabled
              className="w-full py-3.5 px-5 rounded-2xl btn-clear-glass opacity-65 text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-not-allowed"
            >
              <CheckCircle2 className="w-5 h-5" />
              탐험 완료!
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onOpenAgeTrack("grammar")}
              className="w-full py-3.5 px-5 rounded-2xl btn-water-glass text-base font-extrabold inline-flex items-center justify-center gap-2"
            >
              문장 탐험 시작
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </>
      )}
    </section>
  );

  const nextMission = (() => {
    if (isPhonicsTrack) {
      if (!effectiveTodayAgeDone) {
        return {
          eyebrow: "지금 할 학습",
          title: isSightWordsTrack ? "사이트워드 놀이" : `파닉스 Step ${phonicsStepNum}`,
          desc: isSightWordsTrack
            ? "오늘의 필수 단어를 소리 내어 익혀요"
            : phonicsStepMeta.titleKr,
          cta: "바로 시작하기",
          onStart: () => onOpenAgeTrack("phonics")
        };
      }
      if (!todayBookDone && book) {
        return {
          eyebrow: "지금 할 학습",
          title: book.title,
          desc: `${activeWk}주차 · ${WEEK_SHORT_TITLE[activeWk]}`,
          cta: "원서 읽기 시작",
          onStart: () => onStartWeek(activeWk)
        };
      }
      if (!todayVocabDone) {
        return {
          eyebrow: "지금 할 학습",
          title: "오늘의 영단어",
          desc: vocabNeedsPronunciation
            ? "발음 확인만 마치면 오늘 단어 완료!"
            : "오늘의 단어를 가볍게 익혀요",
          cta: "영단어 시작하기",
          onStart: onOpenVocab
        };
      }
    } else {
      if (!todayBookDone && book) {
        return {
          eyebrow: "지금 할 학습",
          title: book.title,
          desc: `${activeWk}주차 · ${WEEK_SHORT_TITLE[activeWk]}`,
          cta: "원서 읽기 시작",
          onStart: () => onStartWeek(activeWk)
        };
      }
      if (!todayVocabDone) {
        return {
          eyebrow: "지금 할 학습",
          title: "오늘의 영단어",
          desc: vocabNeedsPronunciation
            ? "발음 확인만 마치면 오늘 단어 완료!"
            : "오늘의 단어를 가볍게 익혀요",
          cta: "영단어 시작하기",
          onStart: onOpenVocab
        };
      }
      if (!effectiveTodayAgeDone) {
        return {
          eyebrow: "지금 할 학습",
          title: `문장·문법 Stage ${grammarStageNum}`,
          desc: grammarStageMeta.titleKr,
          cta: "문장 탐험 시작",
          onStart: () => onOpenAgeTrack("grammar")
        };
      }
    }

    if (onOpenLifeBasics) {
      return {
        eyebrow: "오늘 미션 완료",
        title: "생활 기초 영어 한 판 해볼까요?",
        desc: "짧은 놀이로 생활 속 영어 표현을 익혀요",
        cta: "바로 시작하기",
        onStart: onOpenLifeBasics
      };
    }

    return null;
  })();

  return (
    <div className="space-y-7">
      {/* Compact Hero Greeting Strip */}
      <div className="pb-5 border-b border-[#e8dfd1] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src="/assets/popo-3d.jpg"
            alt="포포"
            className="w-16 h-16 rounded-full object-cover border-2 border-cyan-300 shadow-sm shrink-0"
          />
          <div className="space-y-0.5">
            <p
              className={`text-xs font-extrabold ${completedMissionCount === 3 ? "text-success-700" : "text-cyan-700"
                }`}
            >
              {completedMissionCount === 3
                ? "오늘의 3가지 미션을 모두 완료했어요!"
                : `${user.grade_label} · 오늘 미션 ${completedMissionCount}/3 완료`}
            </p>
            <h2 className="text-xl md:text-2xl font-extrabold text-slate-900">
              {user.name} 대원, 오늘의 3가지 미션!
            </h2>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowTreasureModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full surface-water-glass text-xs md:text-sm font-extrabold text-sky-900 hover:brightness-105 transition cursor-pointer shrink-0"
        >
          <img
            src="/assets/pearl-badge-3d.jpg"
            alt="진주"
            className="w-5 h-5 rounded-full object-cover"
          />
          보물함 {totalPearls}/12 진주
        </button>
      </div>

      {/* Next Up Primary Focus Card */}
      {nextMission && (
        <section className="card-clear-glass rounded-3xl p-5 sm:p-6 border border-sky-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-extrabold text-sky-700">{nextMission.eyebrow}</p>
            <h3 className="text-lg sm:text-xl font-black text-slate-900 truncate">
              {nextMission.title}
            </h3>
            <p className="text-xs sm:text-sm font-semibold text-slate-600 truncate">
              {nextMission.desc}
            </p>
          </div>
          <button
            type="button"
            onClick={nextMission.onStart}
            className="btn-water-glass px-6 py-3.5 rounded-2xl text-base font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <span>{nextMission.cta}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* 3-Column Bento Mission Board (Phonics-first order for phonics track; Clear Frosted Glass + Popo Stamp) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        {isPhonicsTrack ? (
          <>
            {ageTrackCard}
            {storybookCard}
            {vocabCard}
          </>
        ) : (
          <>
            {storybookCard}
            {vocabCard}
            {ageTrackCard}
          </>
        )}
      </div>

      {/* Standalone Alphabet A-Z Banner (Teacher ON/OFF controlled per student) */}
      {user.alphabet_enabled && onOpenAlphabet && (
        <section className="card-clear-glass rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/assets/popo-3d.jpg"
              alt="포포"
              className="w-14 h-14 rounded-2xl object-cover border-2 border-amber-200 shadow-xs shrink-0"
            />
            <h3 className="text-lg md:text-xl font-black text-slate-900">알파벳 A–Z</h3>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {ALPHABET_ISLANDS.map((isl) => {
                const done = Number(alphabetProgress?.island_stars?.[String(isl.id)] || 0) > 0;
                return (
                  <span
                    key={isl.id}
                    className={`px-2.5 py-1 rounded-full text-xs font-extrabold border ${
                      done
                        ? "bg-sky-50 border-sky-200 text-sky-700"
                        : "bg-[#fdfaf2] border-[#e5dcc9] text-slate-600"
                    }`}
                  >
                    {isl.rangeLabel}
                  </span>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onOpenAlphabet}
              className="btn-water-glass px-5 py-3 rounded-2xl text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span>시작하기</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Standalone Life Basics Direct-Play Banner */}
      {onOpenLifeBasics && (() => {
        const masteredItems = Number(lifeBasicsProgress?.mastered_item_count || 0);

        return (
          <section className="card-clear-glass rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 text-sky-800 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-lg md:text-xl font-black text-slate-900">생활 기초 영어</h3>
                <p className="text-xs font-semibold text-slate-600 mt-0.5 truncate">
                  {masteredItems > 0
                    ? `지금까지 익힌 표현 ${masteredItems}개`
                    : "지금 바로 짧게 시작해 보세요"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenLifeBasics}
              className="btn-water-glass px-5 py-3 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer shrink-0"
            >
              <span>바로 시작</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </section>
        );
      })()}

      {/* Seasonal Bonus Special Banner (Optional, independent from 3 core daily missions) */}
      {(() => {
        const featuredSong = pickRecommendedSongForStudent(seasonalSongs, user);
        if (!featuredSong || !onOpenSeasonalSong) return null;
        const meta = getSeasonVisualMeta(featuredSong.season_key);
        const prog = songProgressMap[featuredSong.id];
        const popoAccessory = featuredSong.track === "senior" ? "rudolph" : "santa";
        const weekFlags = [
          { num: 1, done: Boolean(prog?.week1_done) },
          { num: 2, done: Boolean(prog?.week2_done) },
          { num: 3, done: Boolean(prog?.week3_done) },
          { num: 4, done: Boolean(prog?.week4_done) }
        ];
        return (
          <section className="relative pt-2">
            <SeasonalTopCap seasonKey={featuredSong.season_key} />
            <div className={`relative rounded-3xl p-5 md:p-6 pt-8 ${meta.cardClass} ${meta.accentRingClass}`}>
              <SeasonalCardAmbient seasonKey={featuredSong.season_key} />

              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <SeasonalPopoAvatar
                    seasonKey={featuredSong.season_key}
                    accessory={popoAccessory}
                    size="md"
                  />
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-black shadow-2xs ${meta.pillBgClass}`}>
                        <Sparkles className="w-3 h-3" />
                        BONUS SPECIAL · {featuredSong.season_label}
                      </span>
                      {featuredSong.has_audio && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-50/95 border border-sky-200 text-[10px] font-extrabold text-sky-700">
                          MP3 음원
                        </span>
                      )}
                      {featuredSong.youtube_url && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-50/95 border border-rose-200 text-[10px] font-extrabold text-rose-700">
                          유튜브
                        </span>
                      )}
                    </div>
                    <h3 className="storybook-font text-lg md:text-xl font-black text-slate-900">
                      {featuredSong.title}
                    </h3>
                    <p className="text-xs font-semibold text-slate-600">{featuredSong.subtitle_kr}</p>
                  </div>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 shrink-0">
                  <div className="flex items-center gap-1.5">
                    {weekFlags.map((w) => (
                      <span
                        key={w.num}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                          w.done
                            ? meta.progressDoneClass
                            : "bg-white/75 border-white/90 text-slate-600"
                        }`}
                      >
                        {w.num}주
                      </span>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenSeasonalSong(featuredSong.id)}
                    className={`px-5 py-3 rounded-2xl ${meta.ctaBtnClass} text-sm font-extrabold inline-flex items-center gap-2 whitespace-nowrap`}
                  >
                    <Music className="w-4 h-4" />
                    {prog?.week4_done ? "캐롤 다시 부르기" : "노래 부르러 가기"}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        );
      })()}

      {/* Animated Pearl Treasure Chest Voyage Popup */}
      {showTreasureModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowTreasureModal(false)}
        >
          <div
            className="w-full max-w-2xl rounded-3xl bg-[#fdfaf2] border border-[#e5dcc9] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-gradient-to-r from-sky-100/80 via-cyan-50 to-amber-50 border-b border-[#e5dcc9] flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/treasure-pearl-3d.jpg"
                  alt="보물함"
                  className="w-10 h-10 rounded-xl object-cover border border-amber-200 shadow-xs"
                />
                <div>
                  <h3 className="text-base md:text-lg font-bold text-slate-900">
                    {user.name} 대원의 바다 진주 보물함
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowTreasureModal(false)}
                className="p-2 rounded-full hover:bg-white/80 text-slate-500 transition"
                aria-label="닫기"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 md:p-6 space-y-5">
              <div className="relative rounded-2xl bg-gradient-to-b from-sky-100/80 via-cyan-50/85 to-sky-100/75 border border-sky-200/80 p-4 overflow-hidden">
                <div className="relative h-[265px] w-full hidden sm:block">
                  <svg
                    viewBox="0 0 800 265"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <defs>
                      <linearGradient id="voyageGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#38bdf8" />
                        <stop offset="50%" stopColor="#06b6d4" />
                        <stop offset="100%" stopColor="#0284c7" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M 40 120 C 70 30, 145 30, 195 130 C 245 230, 355 230, 405 130 C 455 30, 555 30, 605 130 C 655 230, 730 220, 765 155"
                      fill="none"
                      stroke="rgba(14, 165, 233, 0.24)"
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeDasharray="10 10"
                    />
                    <path
                      d="M 40 120 C 70 30, 145 30, 195 130 C 245 230, 355 230, 405 130 C 455 30, 555 30, 605 130 C 655 230, 730 220, 765 155"
                      fill="none"
                      stroke="url(#voyageGrad)"
                      strokeWidth="6"
                      strokeLinecap="round"
                      pathLength={100}
                      strokeDasharray="100"
                      strokeDashoffset={100 - Math.min(100, Math.round((animPearls / 12) * 100))}
                      style={{ transition: "stroke-dashoffset 0.7s ease-out" }}
                    />
                  </svg>

                  {TREASURE_STAGES.map((stage, idx) => {
                    const stageStart = idx * 3;
                    const stageFilled = Math.max(0, Math.min(3, animPearls - stageStart));
                    const isStageReached = animPearls > stageStart;
                    const isStageComplete = stageFilled === 3;
                    return (
                      <div
                        key={stage.week}
                        className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center z-10"
                        style={{ left: `${stage.xPct}%`, top: `${stage.yPct}%` }}
                      >
                        <div className="relative">
                          <img
                            src={stage.img}
                            alt={stage.name}
                            className={`w-20 h-20 rounded-full object-cover border-[3px] shadow-md transition-all duration-500 ${isStageComplete
                              ? "border-cyan-400 ring-4 ring-cyan-200/70 scale-105"
                              : isStageReached
                                ? "border-sky-300 ring-2 ring-sky-200/60"
                                : "border-white/80 opacity-80 grayscale-[25%]"
                              }`}
                          />
                          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-white/90 backdrop-blur-xs px-1.5 py-0.5 rounded-full border border-sky-200 shadow-xs">
                            {[0, 1, 2].map((dot) => (
                              <img
                                key={dot}
                                src="/assets/pearl-badge-3d.jpg"
                                alt="진주"
                                className={`w-4 h-4 rounded-full object-cover transition-all duration-300 ${dot < stageFilled
                                  ? "scale-110 opacity-100 ring-1 ring-cyan-400"
                                  : "scale-90 opacity-25 grayscale"
                                  }`}
                              />
                            ))}
                          </div>
                        </div>
                        <span className="mt-3 px-2.5 py-0.5 rounded-full bg-white/90 border border-sky-200/80 text-[11px] font-bold text-slate-800 whitespace-nowrap shadow-xs">
                          {stage.name}
                        </span>
                      </div>
                    );
                  })}

                  <div
                    className="absolute -translate-x-1/2 -translate-y-1/2 transition-all duration-700 ease-in-out z-20 pointer-events-none"
                    style={{
                      left: animPearls === 0 ? "6%" : TREASURE_STAGES[popoStageIdx].popoLeft,
                      top: animPearls === 0 ? "44%" : TREASURE_STAGES[popoStageIdx].popoTop
                    }}
                  >
                    <div className="animate-popo-swim relative">
                      <img
                        src="/assets/popo-3d.jpg"
                        alt="헤엄치는 포포"
                        className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-lg ring-2 ring-cyan-300"
                      />
                      <span className="animate-bubble-1 absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-white/90 border border-sky-300" />
                      <span className="animate-bubble-2 absolute top-1 -right-3 w-2 h-2 rounded-full bg-white/80 border border-sky-200" />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:hidden">
                  {TREASURE_STAGES.map((stage, idx) => {
                    const stageStart = idx * 3;
                    const stageFilled = Math.max(0, Math.min(3, animPearls - stageStart));
                    const isActive = animPearls > 0 && popoStageIdx === idx;
                    return (
                      <div
                        key={stage.week}
                        className={`rounded-xl p-2.5 border flex flex-col items-center text-center gap-1.5 ${idx % 2 === 1 ? "mt-4" : ""
                          } ${isActive ? "surface-water-glass" : "bg-white/75 border-sky-200/70"}`}
                      >
                        <div className="relative">
                          <img
                            src={stage.img}
                            alt={stage.name}
                            className="w-16 h-16 rounded-full object-cover border-2 border-white shadow-sm"
                          />
                          {isActive && (
                            <img
                              src="/assets/popo-3d.jpg"
                              alt="포포"
                              className="animate-popo-swim w-8 h-8 rounded-full object-cover border-2 border-white shadow absolute -top-2 -right-2"
                            />
                          )}
                        </div>
                        <div className="text-[11px] font-bold text-slate-900">{stage.name}</div>
                        <div className="flex items-center gap-1">
                          {[0, 1, 2].map((dot) => (
                            <img
                              key={dot}
                              src="/assets/pearl-badge-3d.jpg"
                              alt="진주"
                              className={`w-3.5 h-3.5 rounded-full object-cover ${dot < stageFilled ? "opacity-100" : "opacity-25 grayscale"
                                }`}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-5 rounded-2xl bg-[#f7f2e7] border border-[#e5dcc9] p-4">
                <div className="relative shrink-0">
                  <img
                    src="/assets/treasure-pearl-3d.jpg"
                    alt="진주 보물함"
                    className="w-24 h-24 rounded-2xl object-cover border-2 border-amber-300 shadow-md"
                  />
                  <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-2.5 py-0.5 rounded-full bg-amber-900 text-amber-50 text-[11px] font-bold shadow-xs">
                    {animPearls} / 12 진주
                  </span>
                </div>

                <div className="flex-1 w-full space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      보물함에 차곡차곡 모인 바다 진주
                    </span>
                    <span className="text-xs font-bold text-sky-700">
                      {animPearls === 12
                        ? "보물함 완성! 대단해요!"
                        : `${12 - animPearls}개 더 모으면 보물함 완성!`}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 pt-1">
                    {Array.from({ length: 12 }).map((_, idx) => {
                      const filled = idx < animPearls;
                      return (
                        <div
                          key={idx}
                          className={`aspect-square rounded-full flex items-center justify-center border transition-all duration-300 ${filled
                            ? "bg-white border-cyan-400 shadow-sm scale-105"
                            : "bg-[#efe7d6] border-[#ddd2bc] scale-95"
                            }`}
                        >
                          <img
                            src="/assets/pearl-badge-3d.jpg"
                            alt={`진주 ${idx + 1}`}
                            className={`w-full h-full rounded-full object-cover transition-all duration-300 ${filled ? "opacity-100 scale-100" : "opacity-20 grayscale scale-75"
                              }`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowTreasureModal(false)}
                  className="px-6 py-2 rounded-full btn-water-glass text-xs font-bold"
                >
                  확인
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
