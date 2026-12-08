<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { einbuergerung } from '@core/index';
  import type { Attempt, ExamKind, FeedbackMode, Selection } from '@core/index';
  import {
    STATES,
    STATE_CODES,
    STATE_TOPIC,
    explanationHtml,
    isStateCode,
    segmentTerms,
    type BegriffSet,
    type EbtItem,
    type EbtTopic,
    type GlossaryEntry,
    type StateCode,
  } from '@core/content/einbuergerung';
  import { shuffle } from '@core/content/flashcards';
  import {
    MAX_QUESTIONS,
    OFFICIAL,
    buildExam,
    buildRetry,
    composition,
    passMark,
    scoreExam,
    type ExamItem,
    type ExamResult,
  } from '@core/engine/einbuergerung';
  import {
    BADGES,
    XP,
    coverage as coverageOf,
    dueIds as dueIdsOf,
    boxOf,
    isMastered,
    isProblem,
    rightCount,
    levelFor,
    longestRun,
    nextStat,
    pickEndless,
    selectForTest,
    readiness as readinessOf,
    streak as streakOf,
    unseenIds as unseenIdsOf,
    type DayLog,
    type QuestionStat,
  } from '@core/engine/einbuergerung-learn';
  import { isoDate } from '@core/engine/sm2';
  import { wordFromGlossary, type GameState, type SavedWord } from '@core/services/einbuergerung-service';
  import { formatMMSS, remainingSeconds } from '@core/engine/exam-timer';
  import EbtProgress from './ebt/EbtProgress.svelte';
  import BegriffeDrill from './ebt/BegriffeDrill.svelte';
  import KarteikastenPanel from './ebt/KarteikastenPanel.svelte';
  import { canSpeak, speak, stopSpeaking } from './ebt/speech';

  let {
    questions,
    base,
    topics = [],
    begriffe = [],
  }: { questions: EbtItem[]; base: string; topics?: EbtTopic[]; begriffe?: BegriffSet[] } = $props();

  const byId = $derived(new Map(questions.map(q => [q.id, q])));
  const imgSrc = (file: string) => `${base}/einbuergerungstest/${file}`;
  const LETTERS = ['A', 'B', 'C', 'D'];
  const PRESETS = [10, 20, 50, 100, MAX_QUESTIONS];
  /** Longest due/weak/topic session in one go — the rest waits for the next round. */
  const PRACTICE_CAP = 50;
  /** Karteikasten round size (box-0 repeats come on top). */
  const KASTEN_CAP = 30;

  // ── setup ────────────────────────────────────────────────────────────────
  type Mode = 'official' | 'endless' | 'custom' | 'topic' | 'new';
  let stateCode: StateCode | '' = $state('');
  let mode = $state<Mode>('official');
  let customCount = $state(20);
  let topicId = $state('');
  let feedback = $state<FeedbackMode>('end');
  let selection: Selection = $state('smart');
  let dailyGoal = $state(20);
  let examDate: string | null = $state(null);
  let history: Attempt[] = $state([]);
  let weakIds: string[] = $state([]);
  let stats: Record<string, QuestionStat> = $state({});
  let days: Record<string, DayLog> = $state({});
  let game: GameState = $state({ bestCombo: 0, perfectDrills: [], badges: {} });
  let words: SavedWord[] = $state([]);
  let speechOk = $state(false);
  let mounted = $state(false);

  onMount(() => {
    const prefs = einbuergerung.prefs();
    if (prefs.state) stateCode = prefs.state;
    feedback = prefs.feedback;
    selection = prefs.selection;
    dailyGoal = prefs.dailyGoal;
    examDate = prefs.examDate;
    if (prefs.count !== OFFICIAL.total) { mode = 'custom'; customCount = prefs.count; }
    speechOk = canSpeak();
    refresh();
    mounted = true;
    return stopSpeaking;
  });

  function refresh(): void {
    history = einbuergerung.history();
    weakIds = einbuergerung.weakIds();
    stats = einbuergerung.stats();
    days = einbuergerung.days();
    game = einbuergerung.game();
    words = einbuergerung.words();
  }

  const count = $derived(
    mode === 'official' ? OFFICIAL.total : Math.max(1, Math.min(MAX_QUESTIONS, Math.floor(customCount) || 1)),
  );
  const split = $derived(composition(count));
  const generalIds = $derived(questions.filter(q => q.part === 'general').map(q => q.id));
  const stateIds = $derived(questions.filter(q => q.state === stateCode).map(q => q.id));
  /** The learner's whole test pool: 300 general + their Bundesland's 10. */
  const poolIds = $derived([...generalIds, ...stateIds]);
  const inPool = (id: string) => {
    const q = byId.get(id);
    return !!q && (q.part === 'general' || q.state === stateCode);
  };
  /** Weak questions that belong to the chosen Bundesland's test (general + own state). */
  const weakForState = $derived(weakIds.filter(inPool));
  const dueForState = $derived(stateCode ? dueIdsOf(poolIds, stats) : []);
  const unseenForState = $derived(stateCode ? unseenIdsOf(poolIds, stats) : []);
  const topicIds = (id: string) => (id === STATE_TOPIC ? stateIds : (topics.find(t => t.id === id)?.ids ?? []));
  const topicMastery = (id: string) => {
    const ids = topicIds(id);
    return { total: ids.length, mastered: ids.filter(i => isMastered(stats[i])).length };
  };
  const generalTopics = $derived(Object.fromEntries(topics.filter(t => t.id !== STATE_TOPIC).map(t => [t.id, t.ids])));

  const recent = $derived([...history].reverse().slice(0, 8));
  const officialRuns = $derived(history.filter(a => a.kind === 'official'));
  const officialPassed = $derived(officialRuns.filter(a => a.passed).length);

  // ── progress / gamification ──────────────────────────────────────────────
  const xpTotal = $derived(Object.values(days).reduce((s, d) => s + (d.xp || 0), 0));
  const level = $derived(levelFor(xpTotal));
  const streakDays = $derived(streakOf(days));
  const todayAnswered = $derived(days[isoDate(new Date())]?.answered ?? 0);
  const cov = $derived(stateCode ? coverageOf(poolIds, stats) : null);
  const ready = $derived(stateCode ? readinessOf(generalIds, stateIds, stats) : null);
  const recentOfficial = $derived(officialRuns.slice(-5).map(a => a.correct));

  function setExamDate(date: string | null): void {
    examDate = date;
    einbuergerung.setPrefs({ examDate: date });
  }

  function setGoal(goal: number): void {
    dailyGoal = goal;
    einbuergerung.setPrefs({ dailyGoal: goal });
  }

  /** Badges earned for the first time since the last check (shown on the result screen). */
  function syncBadges(): string[] {
    if (!isStateCode(stateCode)) return [];
    const fresh = einbuergerung.syncBadges({ poolIds, stateIds, topics: generalTopics });
    game = einbuergerung.game();
    return fresh;
  }

  // ── saved words ──────────────────────────────────────────────────────────
  const isSaved = (term: GlossaryEntry) => {
    const w = wordFromGlossary(term);
    return words.some(s => s.de === w.de && s.article === w.article);
  };

  function toggleSave(term: GlossaryEntry, qid: string): void {
    einbuergerung.toggleWord(term, qid);
    words = einbuergerung.words();
    const fresh = syncBadges();
    if (fresh.length) toast = fresh;
  }

  /** Badge unlocks outside a result screen (e.g. saving a word) — a short banner. */
  let toast: string[] = $state([]);
  const badgeById = (id: string) => BADGES.find(b => b.id === id);

  // ── exam ─────────────────────────────────────────────────────────────────
  type Phase = 'setup' | 'exam' | 'result' | 'drill';
  let phase: Phase = $state('setup');
  let kind = $state<ExamKind>('official');
  let items: ExamItem[] = $state([]);
  let answers: (number | null)[] = $state([]);
  let current = $state(0);
  let startedAt = $state(0);
  let now = $state(Date.now());
  let timer: ReturnType<typeof setInterval> | undefined;
  /** Right answers in a row (practice mode, live). */
  let run = $state(0);
  let bestRun = $state(0);
  let speaking = $state(false);

  const timed = $derived(kind === 'official');
  const remaining = $derived(timed ? remainingSeconds(startedAt, OFFICIAL.minutes, now) : 0);
  const elapsed = $derived(Math.floor((now - startedAt) / 1000));
  const item = $derived(items[current]);
  const q = $derived(item ? byId.get(item.id) : undefined);
  const chosen = $derived(answers[current] ?? null);
  /** Endless mode always shows the solution right away. */
  const endless = $derived(kind === 'endless');
  /** Karteikasten round: saves each answer at once and repeats Lernfach questions. */
  const kasten = $derived(kind === 'kasten');
  const instant = $derived(feedback === 'instant' || endless || kasten);
  /** Box move per answered position in a Karteikasten round. */
  let moves: ({ from: number | null; to: number } | undefined)[] = $state([]);
  /** In practice mode an answered question is locked and shows the solution. */
  const revealed = $derived(instant && chosen !== null);
  const answeredCount = $derived(answers.filter(a => a !== null).length);
  /** Only a full test (official or custom size) gets Bestanden / Nicht bestanden; practice rounds just show the score. */
  const examLike = $derived(kind === 'official' || kind === 'custom');
  const skipped = $derived(answers.length - answeredCount);

  function begin(nextKind: ExamKind, nextItems: ExamItem[]): void {
    if (!isStateCode(stateCode) || nextItems.length === 0) return;
    einbuergerung.setPrefs({ state: stateCode, count: mode === 'custom' ? count : OFFICIAL.total, feedback, selection });
    kind = nextKind;
    items = nextItems;
    answers = nextItems.map(() => null);
    run = 0;
    bestRun = 0;
    moves = [];
    toast = [];
    jumpTo(0);
    startedAt = Date.now();
    now = startedAt;
    result = null;
    phase = 'exam';
    clearInterval(timer);
    timer = setInterval(() => {
      now = Date.now();
      if (timed && remaining <= 0) submit();
    }, 1000);
    void tick().then(scrollToExam);
  }

  const pick = (ids: string[], n: number) => shuffle(ids).slice(0, n);

  function startNew(): void {
    if (!isStateCode(stateCode)) return;
    switch (mode) {
      case 'official':
      case 'custom':
        // Same format as the real test either way; 'smart' asks unseen questions first and caps reviews.
        return begin(mode, selection === 'smart'
          ? buildExam(questions, stateCode, count, Math.random, (ids, n) => selectForTest(ids, stats, n))
          : buildExam(questions, stateCode, count));
      case 'endless': {
        const first = pickEndless(poolIds, stats, []);
        return begin('endless', first ? buildRetry(questions, [first]) : []);
      }
      case 'topic':
        return begin('topic', buildRetry(questions, pick(topicIds(topicId), PRACTICE_CAP)));
      case 'new':
        return begin('new', buildRetry(questions, pick(unseenForState, count)));
    }
  }

  /** Karteikasten round over today's due questions, in queue order (lowest Fach first). */
  function startKasten(): void {
    begin('kasten', dueForState.slice(0, KASTEN_CAP).flatMap(id => buildRetry(questions, [id])));
  }

  /** Same settings again from the result screen (a new draw for random modes). */
  function again(): void {
    if (kind === 'retry') startRetry(weakForState.slice(0, PRACTICE_CAP));
    else if (kind === 'kasten') startKasten();
    else startNew();
  }

  /** Endless mode: append a freshly drawn question and move to it. */
  function nextEndless(): void {
    const recent = items.map(i => i.id);
    // Answers given in this session aren't stored yet, so weigh them in locally.
    const live = { ...stats };
    items.forEach((it, i) => {
      const a = answers[i];
      if (a !== null) live[it.id] = nextStat(live[it.id], a === byId.get(it.id)?.answer, new Date());
    });
    const id = pickEndless(poolIds, live, recent);
    if (!id) return;
    items = [...items, ...buildRetry(questions, [id])];
    answers = [...answers, null];
    go(1);
  }

  function startRetry(ids: string[]): void {
    begin('retry', buildRetry(questions, ids));
  }

  const startDisabled = $derived(
    !stateCode ||
      (mode === 'topic' && topicIds(topicId).length === 0) ||
      (mode === 'new' && unseenForState.length === 0),
  );

  function choose(pos: number): void {
    if (!item || !q || revealed) return;
    const first = answers[current] === null;
    answers[current] = item.order[pos];
    if (instant && first) {
      run = item.order[pos] === q.answer ? run + 1 : 0;
      bestRun = Math.max(bestRun, run);
    }
    if (kasten && first) kastenAnswer(item.id, item.order[pos] === q.answer);
    if (instant) void tick().then(showVerdict);
  }

  /** The right/wrong line under the options in practice mode. */
  let verdictEl: HTMLElement | undefined = $state();

  /**
   * On a phone the verdict and explanation land below the fold, so the learner
   * couldn't see whether they were right. Scroll just enough to show it.
   */
  function showVerdict(): void {
    if (!verdictEl) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    verdictEl.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  }

  /**
   * Saves a Karteikasten answer at once and, while the question is still in the
   * Lernfach, queues it again a few questions later (unless it's already pending).
   */
  function kastenAnswer(id: string, correct: boolean): void {
    const before = stats[id];
    const after = einbuergerung.answer(id, correct);
    stats = { ...stats, [id]: after };
    moves[current] = { from: before ? boxOf(before) : null, to: boxOf(after) };
    if (boxOf(after) !== 0) return;
    if (items.some((it, i) => i > current && it.id === id && answers[i] === null)) return;
    const at = Math.min(items.length, current + 3 + Math.floor(Math.random() * 3));
    items = [...items.slice(0, at), ...buildRetry(questions, [id]), ...items.slice(at)];
    answers = [...answers.slice(0, at), null, ...answers.slice(at)];
    moves = [...moves.slice(0, at), undefined, ...moves.slice(at)];
  }

  function go(delta: number): void {
    const next = current + delta;
    if (next >= 0 && next < items.length) { jumpTo(next); scrollToExam(); }
  }

  function jumpTo(i: number): void {
    current = i;
    ask = null;
    helpOpen = false;
    activeTerm = null;
    stopSpeaking();
    speaking = false;
  }

  function readAloud(question: EbtItem, order: number[]): void {
    if (speaking) { stopSpeaking(); speaking = false; return; }
    const parts = [question.question];
    if (question.imageMode !== 'options') order.forEach((o, pos) => parts.push(`${LETTERS[pos]}: ${question.options[o]}`));
    speaking = true;
    speak(parts, () => (speaking = false));
  }

  // ── English help ─────────────────────────────────────────────────────────
  /** English translation of the current question + options, opened on demand. */
  let helpOpen = $state(false);
  /** The glossary word the learner tapped, scoped to its question. */
  let activeTerm: { qid: string; term: GlossaryEntry } | null = $state(null);

  function toggleTerm(qid: string, term: GlossaryEntry): void {
    activeTerm = activeTerm?.qid === qid && activeTerm.term.de === term.de ? null : { qid, term };
  }

  /** In-page confirmation (instead of the browser's confirm()) for handing in with open questions, or quitting. */
  let ask: 'submit' | 'cancel' | null = $state(null);
  let askEl: HTMLElement | undefined = $state();
  /** Positions (0-based) of questions still without an answer. */
  const openPositions = $derived(answers.flatMap((a, i) => (a === null ? [i] : [])));

  function openAsk(what: 'submit' | 'cancel'): void {
    ask = what;
    void tick().then(() => askEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  function requestSubmit(): void {
    if (endless || kasten) return finishOpen();
    if (openPositions.length > 0) return openAsk('submit');
    submit();
  }

  /** Ends an endless/Karteikasten round: only answered questions count; none answered → back to setup. */
  function finishOpen(): void {
    const keep = items.map((_, i) => i).filter(i => answers[i] !== null);
    if (keep.length === 0) return backToSetup();
    items = keep.map(i => items[i]!);
    answers = keep.map(i => answers[i]!);
    moves = keep.map(i => moves[i]);
    current = Math.min(current, items.length - 1);
    submit();
  }

  // ── result ───────────────────────────────────────────────────────────────
  let result: ExamResult | null = $state(null);
  let showAll = $state(false);
  let reward: { xp: number; levelUp: string | null; badges: string[]; goalReached: boolean; combo: number } | null = $state(null);

  function submit(): void {
    if (phase !== 'exam' || !isStateCode(stateCode)) return;
    clearInterval(timer);
    stopSpeaking();
    result = scoreExam(items, answers, byId);
    const wrong = new Set(result.wrongIds);
    const combo = Math.max(bestRun, longestRun(items.map(i => !wrong.has(i.id))));
    const levelBefore = level.level;
    const goalBefore = todayAnswered >= dailyGoal;
    const { xp } = einbuergerung.record({
      state: stateCode,
      kind,
      answeredIds: items.filter((_, i) => answers[i] !== null).map(i => i.id),
      result,
      durationSec: (Date.now() - startedAt) / 1000,
      combo,
      statsSaved: kind === 'kasten',
    });
    refresh();
    const badges = syncBadges();
    reward = {
      xp,
      levelUp: level.level > levelBefore ? `${level.icon} ${level.name}` : null,
      badges,
      goalReached: !goalBefore && todayAnswered >= dailyGoal,
      combo,
    };
    showAll = false;
    phase = 'result';
    void tick().then(() => scrollToCard(document.querySelector<HTMLElement>('.ebt .result')));
  }

  function backToSetup(): void {
    clearInterval(timer);
    stopSpeaking();
    phase = 'setup';
    scrollTop();
  }

  function openDrill(): void {
    toast = [];
    phase = 'drill';
    scrollTop();
  }

  function drillFinished(): void {
    refresh();
    const fresh = syncBadges();
    if (fresh.length) toast = fresh;
  }

  function scrollTop(): void {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0 });
  }

  /** The exam card, so moving between questions keeps it in view instead of jumping to the page intro. */
  let examEl: HTMLElement | undefined = $state();

  /** Brings the top of the question card just below the sticky top bar (only if it's scrolled out of view). */
  function scrollToExam(): void {
    scrollToCard(examEl);
  }

  /**
   * Phones: the question and all its answers should fit on one screen (between the
   * top bar and the pinned Zurück/Weiter bar). When a card is too tall, shrink in
   * order: the photo above the question, line spacing, then the text (to 85 %).
   * Questions whose answers are pictures are left as they are.
   */
  function fitCard(): void {
    const el = examEl;
    if (!el) return;
    for (const v of ['--fit', '--stem-max']) el.style.removeProperty(v);
    delete el.dataset.tight;
    // Picture answers (e.g. Landeswappen) already work well as they are: leave them alone.
    if (window.innerWidth > 600 || el.querySelector('.opt-img')) return;
    const last = el.querySelector<HTMLElement>('.options .option:last-child');
    if (!last) return;
    const bar = document.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? 0;
    const nav = el.querySelector<HTMLElement>('.nav');
    const navH = nav && getComputedStyle(nav).position === 'sticky' ? nav.offsetHeight : 0;
    const avail = window.innerHeight - bar - navH;
    const over = () => last.getBoundingClientRect().bottom - el.getBoundingClientRect().top + 12 - avail;
    if (over() <= 0) return;
    const stem = el.querySelector<HTMLImageElement>('.stem-fig img');
    if (stem && stem.offsetHeight > 0) {
      el.style.setProperty('--stem-max', `${Math.max(90, stem.offsetHeight - over())}px`);
      if (over() <= 0) return;
    }
    // Tighter line spacing and padding first; smaller text only if that's not enough.
    el.dataset.tight = '';
    if (over() <= 0) return;
    for (const f of [0.95, 0.9, 0.85]) {
      el.style.setProperty('--fit', String(f));
      if (over() <= 0) return;
    }
  }

  $effect(() => {
    if (phase === 'exam' && current >= 0 && items.length) void tick().then(fitCard);
  });

  function scrollToCard(el: HTMLElement | null | undefined): void {
    if (!el) return scrollTop();
    const bar = document.querySelector<HTMLElement>('.topbar')?.offsetHeight ?? 0;
    const top = el.getBoundingClientRect().top;
    if (top >= bar && top < window.innerHeight / 3) return;
    window.scrollTo({ top: Math.max(0, window.scrollY + top - bar - 8) });
  }

  // ── picture popup ────────────────────────────────────────────────────────
  /** Question photos show as a cropped preview of fixed size; tapping opens the whole picture. */
  let zoom: { src: string; credit?: string } | null = $state(null);
  let zoomDlg: HTMLDialogElement | undefined = $state();

  function openZoom(src: string, credit?: string): void {
    zoom = { src, credit };
    void tick().then(() => zoomDlg?.showModal());
  }

  function onKey(e: KeyboardEvent): void {
    if (zoom || phase !== 'exam' || e.metaKey || e.ctrlKey || e.altKey) return;
    if ((e.target as HTMLElement | null)?.closest('input, select, textarea')) return;
    const n = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
    if (n >= 0 && e.key.length === 1) { choose(n); e.preventDefault(); }
    else if (e.key === 'ArrowRight' || (e.key === 'Enter' && chosen !== null)) {
      if (current < items.length - 1) go(1);
      else if (endless && chosen !== null) nextEndless();
      else if (e.key === 'Enter' && !endless) requestSubmit();
      e.preventDefault();
    } else if (e.key === 'ArrowLeft') { go(-1); e.preventDefault(); }
    else if (e.key.toLowerCase() === 'e' && q?.help) { helpOpen = !helpOpen; e.preventDefault(); }
    else if (e.key.toLowerCase() === 'l' && speechOk && q && item) { readAloud(q, item.order); e.preventDefault(); }
  }

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const KIND_LABEL: Record<ExamKind, string> = {
    official: 'Testsimulation',
    custom: 'Eigene Anzahl',
    retry: 'Wiederholung',
    topic: 'Thema',
    new: 'Neue Fragen',
    due: 'Fällige Fragen',
    endless: 'Endlos-Modus',
    kasten: 'Karteikasten',
  };
  const fachName = (b: number) => (b === 0 ? 'Lernfach' : `Fach ${b}`);
  /** Karteikasten round summary per question, start Fach vs. end Fach: moved up vs. fell back. */
  const kastenSummary = $derived.by(() => {
    // A scratch map rebuilt on every run of this $derived, never read reactively.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const net = new Map<string, { from: number | null; to: number }>();
    moves.forEach((m, i) => {
      const id = items[i]?.id;
      if (!m || !id) return;
      const seen = net.get(id);
      net.set(id, { from: seen ? seen.from : m.from, to: m.to });
    });
    const all = [...net.values()];
    return {
      up: all.filter(m => m.from === null || m.to > m.from).length,
      back: all.filter(m => m.from !== null && m.to < m.from).length,
    };
  });
  const topicName = (id: string) => (id === STATE_TOPIC && isStateCode(stateCode) ? STATES[stateCode] : topics.find(t => t.id === id)?.de ?? '');
</script>

<svelte:window onkeydown={onKey} onresize={fitCard} />

{#snippet questionHead(question: EbtItem)}
  <p class="q-tag">
    {#if question.part === 'state' && question.state}
      Landesfrage · {STATES[question.state]}
    {:else}
      Allgemeine Frage
    {/if}
    {#if isProblem(stats[question.id])}<span class="problem-tag" title="Schon oft falsch beantwortet — lies die Erklärung genau">⚠ Problemfrage</span>{/if}
    <span class="q-num">Nr. {question.id}</span>
  </p>
  <p class="q-text">
    {#each segmentTerms(question.question, question.help?.glossary) as seg}
      {#if seg.term}
        {@const term = seg.term}
        <button
          type="button"
          class="term"
          class:on={activeTerm?.qid === question.id && activeTerm.term.de === term.de}
          onclick={() => toggleTerm(question.id, term)}
        >{seg.text}</button>
      {:else}{seg.text}{/if}
    {/each}
  </p>
  {#if activeTerm?.qid === question.id}
    {@render termCard(activeTerm.term, question.id)}
  {/if}
  {#if question.imageMode === 'stem' && question.images}
    {@const src = imgSrc(question.images[0])}
    <figure class="stem-fig">
      <button type="button" class="zoom-thumb" aria-label="Bild vergrößern" onclick={() => openZoom(src, question.imageCredit)}>
        <img {src} alt="Abbildung zur Frage" loading="lazy" />
        <span class="zoom-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
        </span>
      </button>
      {#if question.imageCredit}<figcaption>{question.imageCredit}</figcaption>{/if}
    </figure>
  {/if}
{/snippet}

{#snippet optionBody(question: EbtItem, original: number, pos: number, showEn: boolean)}
  <span class="letter" aria-hidden="true">{LETTERS[pos]}</span>
  {#if question.imageMode === 'options' && question.images}
    <img class="opt-img" src={imgSrc(question.images[original])} alt={`Bild ${LETTERS[pos]}`} loading="lazy" />
  {:else}
    <span class="opt-text">
      {question.options[original]}
      {#if showEn && question.help}<span class="opt-en" lang="en">{question.help.options[original]}</span>{/if}
    </span>
  {/if}
{/snippet}

{#snippet termCard(term: GlossaryEntry, qid: string)}
  {@const saved = isSaved(term)}
  <div class="term-card" role="status">
    <span class="term-def">
      <strong lang="de">{term.de}</strong> = <span lang="en">{term.en}</span>
      {#if term.note}<span class="term-note">({term.note})</span>{/if}
    </span>
    <button type="button" class="save" class:saved aria-pressed={saved} onclick={() => toggleSave(term, qid)}>
      {saved ? '★ gespeichert' : '☆ Karteikarte'}
    </button>
  </div>
{/snippet}

{#snippet helpPanel(question: EbtItem)}
  {#if question.help}
    <div class="help" lang="en">
      <p class="help-q">{question.help.question}</p>
      {#if question.help.glossary.length > 0}
        <div class="help-words">
          <span class="help-label">Wörter:</span>
          {#each question.help.glossary as term}
            <button
              type="button"
              class="word-chip"
              class:on={activeTerm?.qid === question.id && activeTerm.term.de === term.de}
              lang="de"
              onclick={() => toggleTerm(question.id, term)}
            >{term.de}</button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet explain(question: EbtItem, chosen: number | null)}
  {#if question.help}
    <div class="explain" lang="en">
      {#if chosen !== null && chosen !== question.answer && question.imageMode !== 'options'}
        <p>
          You chose <em>“{question.help.options[chosen]}”</em> — the correct answer is
          <em>“{question.help.options[question.answer]}”</em>.
        </p>
      {/if}
      <!-- explanationHtml escapes the text first and only adds <strong> for **bold**. -->
      <!-- eslint-disable-next-line svelte/no-at-html-tags -->
      <p>{@html explanationHtml(question.help.explanation)}</p>
    </div>
  {/if}
{/snippet}

<div class="ebt">
  {#if toast.length > 0 && phase !== 'result'}
    <div class="toast" role="status">
      {#each toast as id}
        {@const b = badgeById(id)}
        {#if b}<span>{b.icon} Neues Abzeichen: <strong>{b.name}</strong></span>{/if}
      {/each}
      <button type="button" class="toast-x" aria-label="Schließen" onclick={() => (toast = [])}>×</button>
    </div>
  {/if}

  {#if phase === 'setup'}
    {#if mounted}
      <EbtProgress
        {level}
        streak={streakDays}
        today={todayAnswered}
        {dailyGoal}
        coverage={cov}
        readiness={ready}
        {recentOfficial}
        badges={game.badges}
        onGoal={setGoal}
      />
      {#if cov}
        <KarteikastenPanel coverage={cov} due={dueForState.length} {examDate} onStart={startKasten} onExamDate={setExamDate} />
      {/if}
    {/if}

    <section class="card panel">
      <h2>Was möchtest du üben?</h2>

      <label class="field">
        <span class="field-label">In welchem Bundesland wohnst du?</span>
        <select bind:value={stateCode}>
          <option value="" disabled>Bundesland wählen …</option>
          {#each STATE_CODES as code}
            <option value={code}>{STATES[code]}</option>
          {/each}
        </select>
        <span class="field-hint">Davon hängen die 3 Landesfragen ab (10 mögliche pro Bundesland).</span>
      </label>

      <fieldset class="field">
        <legend class="field-label">Modus</legend>
        <label class="choice">
          <input type="radio" bind:group={mode} value="official" />
          <span>
            <strong>Testsimulation — 33 Fragen</strong>
            <span class="choice-sub">30 allgemeine + 3 Landesfragen, 60 Minuten, bestanden ab 17 richtigen Antworten</span>
          </span>
        </label>
        <label class="choice">
          <input type="radio" bind:group={mode} value="endless" />
          <span>
            <strong>Endlos-Modus ♾️</strong>
            <span class="choice-sub">Eine Frage nach der anderen, so lange du willst — mit Lösung sofort; falsche und fällige Fragen kommen öfter</span>
          </span>
        </label>
        <label class="choice">
          <input type="radio" bind:group={mode} value="new" />
          <span>
            <strong>Nur neue Fragen {#if stateCode}<span class="count-pill">{unseenForState.length}</span>{/if}</strong>
            <span class="choice-sub">Fragen, die du noch nie gesehen hast</span>
          </span>
        </label>
        <label class="choice">
          <input type="radio" bind:group={mode} value="topic" />
          <span>
            <strong>Nach Thema</strong>
            <span class="choice-sub">Zusammenhängende Fragen hintereinander üben</span>
          </span>
        </label>
        {#if mode === 'topic'}
          <div class="topics" role="radiogroup" aria-label="Thema">
            {#each topics as t}
              {#if t.id !== STATE_TOPIC || stateCode}
                {@const m = topicMastery(t.id)}
                <button
                  type="button"
                  role="radio"
                  aria-checked={topicId === t.id}
                  class="topic"
                  class:active={topicId === t.id}
                  onclick={() => (topicId = t.id)}
                >
                  <span class="t-name">{topicName(t.id)}</span>
                  <span class="t-en" lang="en">{t.en}</span>
                  <span class="t-meter" aria-label={`${m.mastered} von ${m.total} gemeistert`}>
                    <span style:width={`${m.total ? (m.mastered / m.total) * 100 : 0}%`}></span>
                  </span>
                  <span class="t-count">{m.mastered}/{m.total} gemeistert</span>
                </button>
              {/if}
            {/each}
          </div>
        {/if}
        <label class="choice">
          <input type="radio" bind:group={mode} value="custom" />
          <span>
            <strong>Eigene Anzahl</strong>
            <span class="choice-sub">zufällige Fragen, ohne Zeitlimit</span>
          </span>
        </label>
        {#if mode === 'custom' || mode === 'new'}
          <div class="custom">
            <div class="chips">
              {#each PRESETS as p}
                <button type="button" class="chip" class:active={count === p} onclick={() => (customCount = p)}>
                  {p === MAX_QUESTIONS ? `Alle (${p})` : p}
                </button>
              {/each}
            </div>
            <label class="count-input">
              <span>Anzahl</span>
              <input type="number" min="1" max={MAX_QUESTIONS} bind:value={customCount} />
            </label>
            {#if mode === 'custom'}
              <p class="field-hint">
                {split.general} allgemeine + {split.state} {split.state === 1 ? 'Landesfrage' : 'Landesfragen'} ·
                bestanden ab {passMark(count)} von {count}
              </p>
            {:else}
              <p class="field-hint">{Math.min(count, unseenForState.length)} von {unseenForState.length} neuen Fragen</p>
            {/if}
          </div>
        {/if}
      </fieldset>

      {#if mode === 'official' || mode === 'custom'}
      <fieldset class="field">
        <legend class="field-label">Fragenauswahl</legend>
        <label class="choice">
          <input type="radio" bind:group={selection} value="smart" />
          <span><strong>Lernoptimiert</strong> <span class="choice-sub">zuerst neue Fragen, höchstens ¼ Wiederholungen</span></span>
        </label>
        <label class="choice">
          <input type="radio" bind:group={selection} value="random" />
          <span><strong>Zufällig</strong> <span class="choice-sub">30 + 3 Fragen ganz zufällig, wie in der echten Prüfung</span></span>
        </label>
      </fieldset>
      {/if}

      {#if mode !== 'endless'}
      <fieldset class="field">
        <legend class="field-label">Lösungen anzeigen</legend>
        <label class="choice">
          <input type="radio" bind:group={feedback} value="end" />
          <span><strong>Am Ende</strong> <span class="choice-sub">wie in der echten Prüfung</span></span>
        </label>
        <label class="choice">
          <input type="radio" bind:group={feedback} value="instant" />
          <span><strong>Nach jeder Frage</strong> <span class="choice-sub">Übungsmodus mit Erklärung und Serienzähler 🔥</span></span>
        </label>
      </fieldset>
      {/if}

      <div class="actions">
        <button type="button" class="btn btn-primary" disabled={startDisabled} onclick={startNew}>Los geht’s</button>
      </div>
      {#if !stateCode}<p class="field-hint">Wähle zuerst dein Bundesland.</p>
      {:else if mode === 'topic' && !topicId}<p class="field-hint">Wähle ein Thema.</p>
      {:else if mode === 'new' && unseenForState.length === 0}<p class="field-hint">Du hast schon alle Fragen gesehen.</p>{/if}
    </section>

    <section class="card panel more">
      <h2>Mehr lernen</h2>
      <div class="more-grid">
        {#if begriffe.length > 0}
          <button type="button" class="more-item" onclick={openDrill}>
            <span class="more-icon" aria-hidden="true">🧩</span>
            <span><strong>Begriffe unterscheiden</strong><span class="choice-sub">Bundestag oder Bundesrat? Kurze Übungen zu leicht verwechselten Begriffen</span></span>
          </button>
        {/if}
        <a class="more-item" href={`${base}/flashcards/einbuergerung/`}>
          <span class="more-icon" aria-hidden="true">🗂️</span>
          <span><strong>Meine Wörter ({words.length})</strong><span class="choice-sub">Gespeicherte Wörter als Karteikarten wiederholen — tippe im Test ein Wort an und dann „☆ Karteikarte“</span></span>
        </a>
      </div>
    </section>

    {#if history.length > 0}
      <section class="card panel">
        <h2>Deine Ergebnisse</h2>
        {#if officialRuns.length > 0}
          <p class="summary">
            Testsimulationen: <strong>{officialPassed} von {officialRuns.length}</strong> bestanden
          </p>
        {/if}
        <ul class="history">
          {#each recent as a}
            <li>
              <span class="h-date">{fmtDate(a.at)}</span>
              <span class="h-kind">{KIND_LABEL[a.kind]} · {a.state}</span>
              <span class="h-score">{a.correct}/{a.total}</span>
              {#if a.kind !== 'endless' && a.kind !== 'kasten'}
                <span class="badge" class:pass={a.passed} class:fail={!a.passed}>
                  {a.passed ? 'bestanden' : 'nicht bestanden'}
                </span>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

  {:else if phase === 'exam' && item && q}
    <section class="card panel exam" bind:this={examEl} onloadcapture={fitCard}>
      <div class="exam-bar">
        <span class="exam-progress">{#if kasten}Karteikasten · Frage {current + 1} von {items.length}{:else if endless}Frage {current + 1} · {answers.filter((a, i) => a !== null && a === byId.get(items[i]!.id)?.answer).length} richtig{:else}Frage {current + 1} von {items.length}{/if}{kind === 'topic' && topicId ? ` · ${topicName(topicId)}` : ''}</span>
        {#if instant && run >= 3}<span class="combo" aria-live="polite">🔥 {run} in Folge</span>{/if}
        <span class="exam-clock" class:low={timed && remaining < 300}>
          {timed ? `⏱ ${formatMMSS(remaining)}` : formatMMSS(elapsed)}
        </span>
      </div>
      {#if !endless}<div class="bar" aria-hidden="true"><span style:width={`${(answeredCount / items.length) * 100}%`}></span></div>{/if}

      {@render questionHead(q)}

      <div class="tools">
        {#if q.help}
          <button type="button" class="help-toggle" aria-expanded={helpOpen} onclick={() => (helpOpen = !helpOpen)}>
            {helpOpen ? 'Englische Hilfe ausblenden' : 'Englische Hilfe'}
          </button>
        {/if}
        {#if speechOk}
          <button type="button" class="help-toggle" aria-pressed={speaking} onclick={() => readAloud(q, item.order)}>
            {speaking ? '■ Stopp' : '🔊 Vorlesen'}
          </button>
        {/if}
      </div>
      {#if q.help && helpOpen}{@render helpPanel(q)}{/if}

      <div class="options" class:img-grid={q.imageMode === 'options'} role="radiogroup" aria-label="Antworten">
        {#each item.order as original, pos (original)}
          <button
            type="button"
            role="radio"
            aria-checked={chosen === original}
            class="option"
            class:selected={chosen === original && !revealed}
            class:correct={revealed && original === q.answer}
            class:wrong={revealed && chosen === original && original !== q.answer}
            disabled={revealed}
            onclick={() => choose(pos)}
          >
            {@render optionBody(q, original, pos, helpOpen || revealed)}
            {#if revealed && original === q.answer}<span class="mark" aria-label="richtig">✓</span>
            {:else if revealed && chosen === original}<span class="mark" aria-label="falsch">✗</span>{/if}
          </button>
        {/each}
      </div>

      {#if revealed}
        {@const move = kasten ? moves[current] : undefined}
        {@const st = stats[q.id]}
        <p class="verdict" class:ok={chosen === q.answer} role="status" bind:this={verdictEl}>
          {chosen === q.answer ? `✓ Richtig! +${XP.correct} XP` : '✗ Leider falsch.'}
          {#if move}
            <span class="move">
              {#if move.from === null}→ {fachName(move.to)}
              {:else if move.to === move.from}{fachName(move.to)}{move.to === 0 ? ' — kommt gleich nochmal' : ''}
              {:else}{fachName(move.from)} → {fachName(move.to)}{/if}
            </span>
          {/if}
        </p>
        {#if kasten && st}<p class="tally">Bisher: ✓ {rightCount(st)} · ✗ {st.wrong}</p>{/if}
        {@render explain(q, chosen)}
      {:else if chosen !== null}
        <p class="saved-hint" role="status">Antwort gespeichert — ob sie richtig ist, siehst du nach dem Abgeben (wie in der echten Prüfung).</p>
      {/if}

      {#if ask}
        <div class="ask" role="alertdialog" aria-labelledby="ask-title" bind:this={askEl}>
          {#if ask === 'submit'}
            <p id="ask-title" class="ask-title">
              {openPositions.length === 1 ? 'Eine Frage ist' : `${openPositions.length} Fragen sind`} noch nicht beantwortet
            </p>
            <p class="ask-text">Offene Fragen zählen als falsch. Tippe eine Nummer an, um sie noch zu beantworten.</p>
            <div class="ask-open">
              {#each openPositions.slice(0, 40) as i}
                <button type="button" class="dot" onclick={() => { jumpTo(i); scrollToExam(); }}>{i + 1}</button>
              {/each}
              {#if openPositions.length > 40}<span class="ask-text">…</span>{/if}
            </div>
            <div class="ask-actions">
              <button type="button" class="btn btn-primary" onclick={() => { jumpTo(openPositions[0]!); scrollToExam(); }}>Zur ersten offenen Frage</button>
              <button type="button" class="btn btn-ghost" onclick={() => { ask = null; submit(); }}>Trotzdem abgeben</button>
            </div>
          {:else}
            <p id="ask-title" class="ask-title">Test abbrechen?</p>
            <p class="ask-text">Das Ergebnis wird nicht gespeichert.</p>
            <div class="ask-actions">
              <button type="button" class="btn btn-secondary" onclick={() => (ask = null)}>Weitermachen</button>
              <button type="button" class="btn btn-ghost danger" onclick={() => { ask = null; backToSetup(); }}>Abbrechen</button>
            </div>
          {/if}
        </div>
      {/if}

      <div class="nav">
        <button type="button" class="btn btn-ghost" disabled={current === 0} onclick={() => go(-1)}>← Zurück</button>
        {#if kasten}
          <span class="nav-end">
            {#if current < items.length - 1}
              <button type="button" class="btn btn-secondary" onclick={finishOpen}>Beenden</button>
              <button type="button" class="btn btn-primary" onclick={() => go(1)}>Weiter →</button>
            {:else}
              <button type="button" class="btn btn-primary" disabled={chosen === null} onclick={finishOpen}>Runde beenden</button>
            {/if}
          </span>
        {:else if current < items.length - 1}
          <button type="button" class="btn btn-primary" onclick={() => go(1)}>Weiter →</button>
        {:else if endless}
          <span class="nav-end">
            <button type="button" class="btn btn-secondary" onclick={finishOpen}>Beenden</button>
            <button type="button" class="btn btn-primary" disabled={chosen === null} onclick={nextEndless}>Nächste Frage →</button>
          </span>
        {:else}
          <button type="button" class="btn btn-primary" onclick={requestSubmit}>Test abgeben</button>
        {/if}
      </div>

      {#if !endless && !kasten}
      <details class="jump">
        <summary>Übersicht · {answeredCount} von {items.length} beantwortet</summary>
        <div class="dots">
          {#each items as it, i}
            {@const ans = answers[i]}
            {@const instantOk = instant && ans !== null ? ans === byId.get(it.id)?.answer : null}
            <button
              type="button"
              class="dot"
              class:current={i === current}
              class:done={ans !== null && instantOk === null}
              class:ok={instantOk === true}
              class:bad={instantOk === false}
              aria-label={`Frage ${i + 1}${ans !== null ? ', beantwortet' : ''}`}
              onclick={() => { jumpTo(i); scrollToExam(); }}
            >{i + 1}</button>
          {/each}
        </div>
        <div class="jump-actions">
          <button type="button" class="btn btn-sm btn-secondary" onclick={requestSubmit}>Jetzt abgeben</button>
          <button type="button" class="btn btn-sm btn-ghost" onclick={() => openAsk('cancel')}>
            Abbrechen
          </button>
        </div>
      </details>
      {/if}
      <p class="kbd-hint">Tastatur: 1–4 oder A–D wählen · ← → blättern · Enter weiter · E Englisch{speechOk ? ' · L vorlesen' : ''}</p>
    </section>

  {:else if phase === 'result' && result}
    <section class="card panel result" class:passed={examLike ? result.passed : result.correct === result.total}>
      <p class="r-lead">{KIND_LABEL[kind]}{kind === 'topic' && topicId ? ` · ${topicName(topicId)}` : ''}{isStateCode(stateCode) ? ` · ${STATES[stateCode]}` : ''}</p>
      <p class="r-score"><strong>{result.correct}</strong> von {result.total} richtig</p>
      {#if skipped > 0}
        <p class="r-split">✓ {result.correct} richtig · ✗ {result.total - result.correct - skipped} falsch · <strong>{skipped} nicht beantwortet</strong></p>
      {/if}
      {#if !examLike}
      <p class="r-verdict">{Math.round((result.correct / result.total) * 100)} % richtig</p>
      {#if kind === 'kasten'}
        <p class="r-time">⬆ {kastenSummary.up} aufgestiegen · ⬇ {kastenSummary.back} zurückgefallen</p>
      {/if}
      {:else}
      <p class="r-verdict">
        {#if result.passed}✅ Bestanden{:else}❌ Nicht bestanden{/if}
        <span class="r-mark">
          ({kind === 'official' ? 'Bestehensgrenze' : 'entspricht'} {result.passMark} von {result.total}{kind === 'official' ? '' : ' — wie 17 von 33'})
        </span>
      </p>
      {/if}
      <p class="r-time">Zeit: {formatMMSS(Math.floor((now - startedAt) / 1000))}</p>
      {#if reward}
        <div class="reward">
          <span class="xp">+{reward.xp} XP</span>
          {#if reward.combo >= 5}<span>🔥 {reward.combo} richtig in Folge</span>{/if}
          {#if reward.goalReached}<span>🎯 Tagesziel erreicht!</span>{/if}
          {#if streakDays > 1}<span>📅 {streakDays} Tage in Folge</span>{/if}
          {#if reward.levelUp}<span class="up">⬆ Neue Stufe: <strong>{reward.levelUp}</strong></span>{/if}
          {#each reward.badges as id}
            {@const b = badgeById(id)}
            {#if b}<span class="new-badge">{b.icon} Neues Abzeichen: <strong>{b.name}</strong></span>{/if}
          {/each}
        </div>
      {/if}
      <div class="actions">
        {#if result.wrongIds.length > 0}
          <button type="button" class="btn btn-primary" onclick={() => startRetry(result!.wrongIds)}>
            Falsche Fragen wiederholen ({result.wrongIds.length})
          </button>
        {/if}
        <button type="button" class="btn btn-secondary" onclick={again}>{kind === 'official' || kind === 'custom' ? 'Neuer Test' : 'Nochmal'}</button>
        <button type="button" class="btn btn-ghost" onclick={backToSetup}>Einstellungen</button>
      </div>
    </section>

    <section class="card panel">
      <div class="review-head">
        <h2>{showAll ? 'Alle Fragen' : 'Falsch beantwortet'}</h2>
        <label class="toggle"><input type="checkbox" bind:checked={showAll} /> alle zeigen</label>
      </div>
      {#if !showAll && result.wrongIds.length === 0}
        <p class="field-hint">Alles richtig — sehr gut! 🎉</p>
      {/if}
      <ol class="review">
        {#each items as it, i}
          {@const rq = byId.get(it.id)}
          {@const ans = answers[i]}
          {#if rq && (showAll || ans !== rq.answer)}
            <li class="review-item">
              <p class="review-num">Frage {i + 1}</p>
              {@render questionHead(rq)}
              <div class="options compact" class:img-grid={rq.imageMode === 'options'}>
                {#each it.order as original, pos (original)}
                  <div
                    class="option static"
                    class:correct={original === rq.answer}
                    class:wrong={ans === original && original !== rq.answer}
                  >
                    {@render optionBody(rq, original, pos, original === rq.answer || original === ans)}
                    {#if original === rq.answer}<span class="tag">richtig</span>
                    {:else if ans === original}<span class="tag">deine Antwort</span>{/if}
                  </div>
                {/each}
              </div>
              {#if ans === null}<p class="skip-note">Nicht beantwortet — zählt als falsch.</p>{/if}
              {@render explain(rq, ans)}
            </li>
          {/if}
        {/each}
      </ol>
    </section>

  {:else if phase === 'drill'}
    <BegriffeDrill sets={begriffe} onExit={backToSetup} onFinish={drillFinished} />
  {/if}

  <dialog class="zoom" bind:this={zoomDlg} aria-label="Bild vergrößert" onclose={() => (zoom = null)} onclick={e => { if (e.target === zoomDlg) zoomDlg?.close(); }}>
    {#if zoom}
      <button type="button" class="zoom-close" aria-label="Schließen" onclick={() => zoomDlg?.close()}>✕</button>
      <figure>
        <img src={zoom.src} alt="Abbildung zur Frage, vergrößert" />
        {#if zoom.credit}<figcaption>{zoom.credit}</figcaption>{/if}
      </figure>
    {/if}
  </dialog>
</div>

<style>
  .ebt { display: flex; flex-direction: column; gap: var(--space-5); max-width: 44rem; }
  .panel { padding: var(--space-6); display: flex; flex-direction: column; gap: var(--space-4); }
  .panel h2 { margin: 0; font-size: var(--text-lg); }
  @media (max-width: 600px) { .panel { padding: var(--space-4); } }

  /* setup */
  .field { display: flex; flex-direction: column; gap: var(--space-2); border: 0; margin: 0; padding: 0; min-width: 0; }
  .field-label { font-weight: 650; color: var(--text); padding: 0; }
  .field-hint { margin: 0; font-size: var(--text-sm); color: var(--text-faint); }
  select, input[type='number'] {
    font: inherit; padding: 0.5rem 0.75rem; border-radius: var(--radius);
    border: 1.5px solid var(--border-input); background: var(--surface); color: var(--text); max-width: 100%;
  }
  .choice {
    display: flex; gap: var(--space-3); align-items: flex-start; padding: 0.6rem 0.8rem;
    border: 1.5px solid var(--border); border-radius: var(--radius); cursor: pointer;
  }
  .choice:has(input:checked) { border-color: var(--brand-400); background: var(--brand-50); }
  .choice input { margin-top: 0.3rem; accent-color: var(--brand-600); }
  .choice-sub { display: block; font-size: var(--text-sm); color: var(--text-muted); }
  .custom { display: flex; flex-direction: column; gap: var(--space-3); padding-left: var(--space-2); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .chip {
    font: inherit; font-size: var(--text-sm); padding: 0.3rem 0.8rem; border-radius: var(--radius-pill);
    border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text); cursor: pointer;
  }
  .chip.active { border-color: var(--brand-600); background: var(--brand-600); color: var(--text-invert); }
  .count-input { display: flex; align-items: center; gap: var(--space-2); }
  .count-input input { width: 6rem; }
  .actions { display: flex; flex-wrap: wrap; gap: var(--space-3); }

  .summary { margin: 0; color: var(--text-muted); }
  .history { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
  .history li {
    display: grid; grid-template-columns: auto 1fr auto auto; gap: var(--space-3); align-items: center;
    padding: 0.45rem 0; border-top: 1px solid var(--border); font-size: var(--text-sm);
  }
  .h-date { color: var(--text-faint); font-variant-numeric: tabular-nums; }
  .h-kind { color: var(--text-muted); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .h-score { font-weight: 700; font-variant-numeric: tabular-nums; }
  .badge { font-size: var(--text-xs); font-weight: 700; padding: 0.1rem 0.5rem; border-radius: var(--radius-pill); }
  .badge.pass { background: var(--ok-bg); color: var(--ok-fg); }
  .badge.fail { background: var(--err-bg); color: var(--err-fg); }

  /* exam */
  .exam-bar { display: flex; justify-content: space-between; align-items: baseline; }
  .exam-progress { font-size: var(--text-sm); color: var(--text-faint); text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; }
  .exam-clock { font-variant-numeric: tabular-nums; color: var(--text-muted); font-weight: 650; }
  .exam-clock.low { color: var(--err-fg); }
  .bar { height: 4px; background: var(--surface-3); border-radius: var(--radius-pill); overflow: hidden; }
  .bar span { display: block; height: 100%; background: var(--brand-500); transition: width var(--transition); }

  .q-tag { margin: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); gap: var(--space-3); font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: var(--brand-700); }
  .q-num { margin-left: auto; color: var(--text-faint); }
  .q-text { margin: 0; font-size: calc(var(--text-lg) * var(--fit, 1)); font-weight: 650; color: var(--text); line-height: var(--leading-snug); }
  .stem-fig { margin: 0; display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-1); }
  /* Fixed-size, cropped preview; the full picture opens in the popup. */
  .zoom-thumb {
    position: relative; display: block; width: 100%; max-width: 26rem; padding: 0; border: 0;
    border-radius: var(--radius); overflow: hidden; background: var(--surface-2); cursor: zoom-in;
  }
  .stem-fig .zoom-thumb img { display: block; width: 100%; height: var(--stem-max, 11rem); object-fit: cover; object-position: center 35%; }
  @media (min-width: 601px) { .stem-fig .zoom-thumb img { height: var(--stem-max, 14rem); } }
  .zoom-icon {
    position: absolute; right: 0.5rem; bottom: 0.5rem; display: grid; place-items: center; width: 2rem; height: 2rem;
    border-radius: 50%; background: rgb(0 0 0 / 0.6); color: var(--on-media); pointer-events: none;
  }
  .zoom-thumb:focus-visible { outline: 2px solid var(--brand-600); outline-offset: 2px; }
  dialog.zoom {
    width: 100vw; height: 100dvh; max-width: none; max-height: none; margin: 0; padding: var(--space-4);
    border: 0; background: var(--media-scrim); color: var(--on-media);
  }
  dialog.zoom[open] { display: grid; place-items: center; }
  dialog.zoom::backdrop { background: var(--media-scrim); }
  dialog.zoom figure { margin: 0; display: flex; flex-direction: column; align-items: center; gap: var(--space-2); max-width: 100%; max-height: 100%; }
  dialog.zoom img { max-width: 100%; max-height: calc(100dvh - 6rem); object-fit: contain; border-radius: var(--radius-sm); }
  dialog.zoom figcaption { font-size: var(--text-xs); color: rgb(255 255 255 / 0.75); text-align: center; }
  .zoom-close {
    position: fixed; top: calc(var(--space-3) + env(safe-area-inset-top)); right: var(--space-3); width: 2.75rem; height: 2.75rem;
    display: grid; place-items: center; border-radius: 50%; border: 0; font-size: 1.25rem; cursor: pointer;
    background: rgb(255 255 255 / 0.15); color: var(--on-media);
  }
  .stem-fig figcaption { font-size: var(--text-xs); color: var(--text-faint); }

  .options { display: flex; flex-direction: column; gap: var(--space-2); }
  .options.img-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .option {
    display: flex; align-items: center; gap: var(--space-3); text-align: left; padding: calc(0.65rem * var(--fit, 1)) 0.9rem;
    font: inherit; font-size: calc(var(--text-base) * var(--fit, 1)); border: 1.5px solid var(--border-strong); border-radius: var(--radius);
    background: var(--surface); color: var(--text); cursor: pointer;
    transition: background var(--transition), border-color var(--transition);
  }
  .img-grid .option { flex-direction: column; align-items: stretch; }
  .option:hover:not(:disabled):not(.static) { background: var(--surface-hover); border-color: var(--brand-400); }
  .option:disabled, .option.static { cursor: default; }
  .option.selected { border-color: var(--brand-600); background: var(--brand-50); box-shadow: 0 0 0 1px var(--brand-600); }
  .option.correct { background: var(--ok-bg); border-color: var(--ok-border); color: var(--ok-fg); font-weight: 600; }
  .option.wrong { background: var(--err-bg); border-color: var(--err-border); color: var(--err-fg); }
  .letter {
    flex-shrink: 0; display: grid; place-items: center; width: 1.6rem; height: 1.6rem; border-radius: 50%;
    font-size: var(--text-sm); font-weight: 700; background: var(--surface-3); color: var(--text-muted);
  }
  .option.selected .letter { background: var(--brand-600); color: var(--text-invert); }
  .opt-text { flex: 1 1 0; min-width: 0; overflow-wrap: break-word; hyphens: auto; }
  .opt-img { display: block; width: 100%; height: 8rem; object-fit: contain; background: var(--surface); border-radius: var(--radius-sm); }
  .compact .opt-img { height: 5.5rem; }
  .tag { margin-left: auto; font-size: var(--text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
  .img-grid .tag { margin-left: 0; }
  @media (max-width: 600px) {
    .option.static:not(.img-grid .option) { flex-wrap: wrap; }
    .option.static .tag { margin-left: 2.35rem; flex-basis: 100%; }
  }

  .verdict { margin: 0; font-weight: 700; color: var(--err-fg); }
  .verdict.ok { color: var(--ok-fg); }
  .nav { display: flex; justify-content: space-between; gap: var(--space-3); }
  .exam:global([data-tight]) .q-text, .exam:global([data-tight]) .opt-text { line-height: 1.35; }
  .exam:global([data-tight]) .options { gap: 0.4rem; }
  .exam:global([data-tight]) .option { padding-block: 0.45rem; }
  .mark { flex-shrink: 0; margin-left: auto; font-size: var(--text-lg); font-weight: 800; line-height: 1; }
  .img-grid .mark { position: absolute; top: 0.4rem; right: 0.5rem; }
  .img-grid .option { position: relative; }
  .saved-hint { margin: 0; font-size: var(--text-sm); color: var(--text-muted); }
  /* Phones: keep Zurück / Weiter pinned to the bottom of the screen, so the next step is always one tap away. */
  @media (max-width: 600px) {
    .exam .nav {
      position: sticky; bottom: 0; z-index: 4;
      margin-inline: calc(-1 * var(--space-4)); padding: var(--space-3) var(--space-4) calc(var(--space-3) + env(safe-area-inset-bottom));
      background: var(--surface); border-top: 1px solid var(--border);
    }
    .verdict { scroll-margin-bottom: 5rem; }
  }
  .problem-tag { font-size: var(--text-xs); font-weight: 700; color: var(--warn-fg); background: var(--warn-bg); padding: 0.05rem 0.5rem; border-radius: var(--radius-pill); text-transform: none; letter-spacing: 0; }
  .move { margin-left: 0.4rem; font-weight: 600; color: var(--text-muted); }
  .tally { margin: 0; font-size: var(--text-sm); color: var(--text-muted); }
  .nav-end { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-3); }

  .jump summary { cursor: pointer; font-size: var(--text-sm); color: var(--text-muted); }
  .dots { display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: var(--space-3); }
  .dot {
    width: 2.1rem; height: 2.1rem; border-radius: var(--radius-sm); font: inherit; font-size: var(--text-xs);
    border: 1.5px solid var(--border); background: var(--surface); color: var(--text-muted); cursor: pointer;
  }
  .dot.done { background: var(--brand-100); border-color: var(--brand-300); color: var(--brand-800); }
  .dot.ok { background: var(--ok-bg); border-color: var(--ok-border); color: var(--ok-fg); }
  .dot.bad { background: var(--err-bg); border-color: var(--err-border); color: var(--err-fg); }
  .dot.current { outline: 2px solid var(--brand-600); outline-offset: 1px; }
  .jump-actions { display: flex; gap: var(--space-2); margin-top: var(--space-3); }
  .kbd-hint { margin: 0; font-size: var(--text-xs); color: var(--text-faint); }
  @media (hover: none) { .kbd-hint { display: none; } }

  /* result */
  .result { border-top: 4px solid var(--err-border); }
  .result.passed { border-top-color: var(--ok-border); }
  .r-lead { margin: 0; font-size: var(--text-sm); color: var(--text-faint); text-transform: uppercase; letter-spacing: 0.04em; font-weight: 700; }
  .r-score { margin: 0; font-size: var(--text-xl); color: var(--text); }
  .r-score strong { font-size: var(--text-3xl); }
  .r-verdict { margin: 0; font-size: var(--text-lg); font-weight: 700; }
  .r-mark { font-size: var(--text-sm); font-weight: 400; color: var(--text-muted); }
  .r-split { margin: 0; font-size: var(--text-sm); color: var(--text-muted); }
  .r-split strong, .skip-note { color: var(--warn-fg); }
  .skip-note { margin: 0; font-size: var(--text-sm); font-weight: 600; }
  .ask {
    display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-4);
    border: 1.5px solid var(--warn-border); border-radius: var(--radius);
    background: var(--warn-bg); scroll-margin-bottom: 6rem;
  }
  .ask-title { margin: 0; font-weight: 700; color: var(--text); }
  .ask-text { margin: 0; font-size: var(--text-sm); color: var(--text-muted); }
  .ask-open { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .ask-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .ask-actions .danger { color: var(--err-fg); }
  .r-time { margin: 0; font-size: var(--text-sm); color: var(--text-faint); }

  .review-head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
  .toggle { font-size: var(--text-sm); color: var(--text-muted); display: flex; gap: var(--space-2); align-items: center; }
  .review { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--space-5); }
  .review-item { display: flex; flex-direction: column; gap: var(--space-3); padding-top: var(--space-4); border-top: 1px solid var(--border); }
  .review-num { margin: 0; font-size: var(--text-xs); color: var(--text-faint); }

  /* English help */
  .term {
    font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: help;
    text-decoration: underline dotted var(--brand-400); text-decoration-thickness: 2px; text-underline-offset: 0.2em;
  }
  .term:hover, .term.on { color: var(--brand-700); text-decoration-style: solid; }
  .term-card {
    margin: 0; padding: 0.45rem 0.75rem; border-radius: var(--radius); font-size: var(--text-sm);
    background: var(--info-bg); border: 1px solid var(--info-border); color: var(--info-fg);
  }
  .term-note { color: var(--text-muted); }
  .help-toggle {
    align-self: flex-start; font: inherit; font-size: var(--text-sm); font-weight: 600; cursor: pointer;
    padding: 0.3rem 0.8rem; border-radius: var(--radius-pill);
    border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text-muted);
  }
  .help-toggle[aria-expanded='true'] { border-color: var(--brand-400); color: var(--brand-700); background: var(--brand-50); }
  .help { display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3) var(--space-4); border-left: 3px solid var(--brand-300); background: var(--surface-2); border-radius: 0 var(--radius) var(--radius) 0; }
  .help-q { margin: 0; font-style: italic; color: var(--text-muted); }
  .help-words { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
  .help-label { font-size: var(--text-xs); font-weight: 700; color: var(--text-faint); text-transform: uppercase; letter-spacing: 0.04em; }
  .word-chip {
    font: inherit; font-size: var(--text-sm); cursor: pointer; padding: 0.15rem 0.6rem; border-radius: var(--radius-pill);
    border: 1px solid var(--border-strong); background: var(--surface); color: var(--text);
  }
  .word-chip.on { border-color: var(--brand-600); background: var(--brand-50); color: var(--brand-700); }
  .opt-en { display: block; margin-top: 0.15rem; font-size: var(--text-sm); font-weight: 400; font-style: italic; color: var(--text-muted); }
  .explain {
    display: flex; flex-direction: column; gap: var(--space-2); padding: var(--space-3) var(--space-4);
    border-radius: var(--radius); background: var(--info-bg); border: 1px solid var(--info-border); color: var(--text);
    font-size: var(--text-sm); line-height: var(--leading-normal);
  }
  .explain p { margin: 0; }
  .explain :global(strong) { color: var(--info-fg); }
  /* learning tools + gamification */
  .count-pill {
    display: inline-block; margin-left: 0.35rem; padding: 0 0.5rem; border-radius: var(--radius-pill);
    font-size: var(--text-xs); font-weight: 700; background: var(--surface-3); color: var(--text-muted); vertical-align: 0.1em;
  }
  .topics { display: grid; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: var(--space-2); padding-left: var(--space-2); }
  .topic {
    display: flex; flex-direction: column; gap: 0.2rem; text-align: left; font: inherit; cursor: pointer;
    padding: 0.55rem 0.75rem; border-radius: var(--radius); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text);
  }
  .topic:hover { border-color: var(--brand-400); }
  .topic.active { border-color: var(--brand-600); background: var(--brand-50); box-shadow: 0 0 0 1px var(--brand-600); }
  .t-name { font-weight: 650; }
  .t-en { font-size: var(--text-xs); color: var(--text-muted); font-style: italic; }
  .t-meter { height: 5px; border-radius: var(--radius-pill); background: var(--surface-3); overflow: hidden; margin-top: 0.2rem; }
  .t-meter span { display: block; height: 100%; background: var(--ok-border); }
  .t-count { font-size: var(--text-xs); color: var(--text-faint); }
  .more-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: var(--space-3); }
  .more-item {
    display: flex; gap: var(--space-3); align-items: flex-start; text-align: left; font: inherit; cursor: pointer; text-decoration: none;
    padding: 0.75rem 0.9rem; border-radius: var(--radius); border: 1.5px solid var(--border-strong); background: var(--surface); color: var(--text);
  }
  .more-item:hover { border-color: var(--brand-400); background: var(--surface-hover); }
  .more-icon { font-size: 1.5rem; line-height: 1; }
  .tools { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .tools .help-toggle { align-self: auto; }
  .help-toggle[aria-pressed='true'] { border-color: var(--brand-400); color: var(--brand-700); background: var(--brand-50); }
  .combo { font-size: var(--text-sm); font-weight: 750; color: var(--warn-fg); }
  .exam-bar { gap: var(--space-3); }
  .reward { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .reward > span { padding: 0.25rem 0.7rem; border-radius: var(--radius-pill); background: var(--surface-2); font-size: var(--text-sm); color: var(--text); }
  .reward .xp { background: var(--brand-600); color: var(--text-invert); font-weight: 750; }
  .reward .up, .reward .new-badge { background: var(--warn-bg); color: var(--warn-fg); }
  .toast {
    position: sticky; top: var(--space-3); z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3);
    padding: 0.6rem 2.4rem 0.6rem 1rem; border-radius: var(--radius); background: var(--warn-bg); border: 1px solid var(--warn-border); color: var(--warn-fg);
  }
  .toast-x { position: absolute; right: 0.5rem; top: 50%; transform: translateY(-50%); font: inherit; font-size: var(--text-lg); background: none; border: 0; cursor: pointer; color: inherit; }
  .term-card { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-2); }
  .save {
    font: inherit; font-size: var(--text-xs); font-weight: 650; cursor: pointer; padding: 0.15rem 0.6rem; border-radius: var(--radius-pill);
    border: 1px solid var(--info-border); background: var(--surface); color: var(--info-fg);
  }
  .save.saved { background: var(--info-fg); color: var(--surface); border-color: var(--info-fg); }
</style>
