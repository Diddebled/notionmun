import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Timer from "./Timer";
import Queue from "./Queue";
import Flag from "./Flag";
import AppTopBar from "./AppTopBar";
import ShortcutLegend from "./ShortcutLegend";
import ConferenceService from "../services/ConferenceService";
import { LiveSessionService } from "../chairCloud";
import { useDaisShortcuts } from "../hooks/useDaisShortcuts";
import EditHistoryControls from "./EditHistoryControls";
import useEditHistory from "../hooks/useEditHistory";
import SpeakerPicker from "./SpeakerPicker";
import FloorTools from "./FloorTools";
import { unspokenOptions } from "../utils/speakersQueue";
import { publicPresenterState } from "../services/desk";

// Shared by the real /session route and the landing page's hero preview,
// which sits outside .app-shell. `linked` enables real navigation only on the
// route, so the preview can't route a visitor off the marketing page.
export default function SessionBoard({
  committeeLabel,
  initialSpeaker = null,
  initialQueue = [],
  initialHistory = [],
  onSessionChange,
  speechLength = 72,
  floorId,
  initialFloor,
  activeMotion,
  suggestions = [],
  linked = true,
  // Padding for everything below the top bar, so the bar itself can run edge to edge.
  contentClassName = "",
}) {
  // The queue is the single source of truth for who's speaking: whoever is
  // at the front is the current speaker, grabbed off the top rather than
  // tracked as separate state that could drift out of sync with the queue
  // itself. A distinct initialSpeaker (the landing hero's demo data) is just
  // prepended ahead of the rest so it becomes that same front-of-queue entry.
  const [queue, setQueue] = useState(() =>
    initialSpeaker ? [initialSpeaker, ...initialQueue] : initialQueue
  );
  const [presenterCommitteeId] = useState(() => ConferenceService.getActiveCommitteeId());
  const currentSpeaker = queue[0] ?? null;
  const [history, setHistory] = useState(initialHistory);
  // Tracked by id, not position, so the selection follows the delegate when
  // Next or a reorder shifts the queue under it.
  const [selectedId, setSelectedId] = useState(null);
  const [legendOpen, setLegendOpen] = useState(false);

  const navigate = useNavigate();
  const timerRef = useRef(null);
  const queueRef = useRef(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tool, setTool] = useState(null);
  const [speechAnchor, setSpeechAnchor] = useState(null);
  const restoreRef = useRef(null);
  const options = unspokenOptions(suggestions, queue);
  const edits = useEditHistory((snapshot) => {
    if (snapshot.queue[0]?.id !== currentSpeaker?.id) restoreRef.current = snapshot.timer ?? null;
    if (snapshot.speech) ConferenceService.restoreSpeaking(snapshot.speech.id, snapshot.speech);
    setQueue(snapshot.queue);
    setHistory(snapshot.history);
    setSelectedId(snapshot.selectedId);
  });

  function changeQueue(next, selection = selectedId) {
    const timer = next[0]?.id === currentSpeaker?.id ? null : timerRef.current?.snapshot();
    edits.record({ queue, history, selectedId, timer }, { queue: next, history, selectedId: selection });
    setQueue(next);
    setSelectedId(selection);
  }

  // The Queue component renders the full queue - the current speaker is
  // just whoever sits at index 0, so moving them (e.g. to the bottom) hands
  // "currently speaking" off to whoever ends up on top, same as any other
  // reorder.
  const clampedQueueIndex = queue.findIndex((entry) => entry.id === selectedId);
  const selectAt = (index) => setSelectedId(queue[index]?.id ?? null);
  // Functional, so held-down arrow keys (several presses before a render) all count.
  const moveSelection = (step) =>
    setSelectedId((id) => {
      const index = queue.findIndex((entry) => entry.id === id);
      const next = index < 0 ? 0 : Math.min(queue.length - 1, Math.max(0, index + step));
      return queue[next]?.id ?? null;
    });

  // A new speaker gets a fresh clock unless undo restores their own speech.
  const currentId = currentSpeaker?.id ?? null;
  const previousSpeakerRef = useRef(currentId);
  useEffect(() => {
    if (previousSpeakerRef.current === currentId) return;
    previousSpeakerRef.current = currentId;
    timerRef.current?.restoreSpeech(restoreRef.current);
    restoreRef.current = null;
  }, [currentId]);

  const onSessionChangeRef = useRef(onSessionChange);
  useEffect(() => {
    onSessionChangeRef.current = onSessionChange;
  });
  useEffect(() => {
    onSessionChangeRef.current?.({ queue, history });
  }, [queue, history]);

  // Only set once the chair hits "Go Live" on /cloud - a purely local
  // session never reads this and never touches Firestore.
  const liveSessionId = LiveSessionService.getActiveSessionId();

  useEffect(() => {
    if (linked) publicPresenterState(presenterCommitteeId, { currentSpeaker, queue, activeMotionLabel: activeMotion });
    if (!liveSessionId) return;
    LiveSessionService.publish(liveSessionId, { currentSpeaker, queue });
  }, [liveSessionId, currentSpeaker, queue, activeMotion, linked]);

  // The one function both the mouse "Next" button and the keyboard shortcut
  // (via Timer's triggerNext) funnel through, so snapshotting here covers
  // undo for both.
  const nextSpeaker = (elapsedSeconds = 0, timer) => {
    if (queue.length === 0) return;

    // The speaker's prior record rides along so undo also un-counts the speech.
    const delegate = ConferenceService.getDelegate(queue[0].id);
    const speechRecord = () => delegate && {
      id: delegate.id,
      hasSpoken: delegate.hasSpoken,
      speakingTime: delegate.speakingTime,
    };

    const before = { queue, history, selectedId, speech: speechRecord(), timer };
    ConferenceService.markSpoken(queue[0].id, Math.round(elapsedSeconds));
    const next = queue.slice(1);
    const spoken = [...history, queue[0]];
    edits.record(before, { queue: next, history: spoken, selectedId, speech: speechRecord() });
    setHistory(spoken);
    setQueue(next);
  };

  // Drives the advance through Timer's own nextSpeaker (via triggerNext)
  // rather than calling the SessionBoard nextSpeaker above directly - that's
  // the only path that computes real elapsed speaking time, same as the
  // mouse "Next" button.
  function recognizeNext() {
    timerRef.current?.triggerNext();
  }

  function removeSelected() {
    if (clampedQueueIndex < 0) return;
    const selection = queue[clampedQueueIndex + 1]?.id ?? queue[clampedQueueIndex - 1]?.id ?? null;
    changeQueue(queue.filter((_, i) => i !== clampedQueueIndex), selection);
  }

  useDaisShortcuts(
    "speakerList",
    {
      "speakerList.recognizeNext": recognizeNext,
      "speakerList.toggleTimer": () => timerRef.current?.toggleRunning(),
      "speakerList.resetTimer": () => timerRef.current?.reset(),
      "speakerList.removeSelected": removeSelected,
      "speakerList.addSpeaker": () => queueRef.current?.focusAddInput(),
      "speakerList.moveUp": () => moveSelection(-1),
      "speakerList.moveDown": () => moveSelection(1),
      "global.undo": edits.undo,
      "speakerList.redo": edits.redo,
      "global.legend": () => setLegendOpen((open) => !open),
      "global.viewRollCall": () => navigate("/rollcall"),
      "global.viewMotions": () => navigate("/motion"),
      "global.viewGeneralVoting": () => navigate("/vote"),
    },
    { active: linked && !pickerOpen && !tool }
  );

  const estimatedMinutes = Math.ceil((queue.length * speechLength) / 60);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <AppTopBar
        committeeLabel={committeeLabel}
        linked={linked}
        current="/session"
        onShowShortcuts={() => setLegendOpen(true)}
      />

      <div className={`session-board-grid grid min-h-0 flex-1 grid-cols-1 gap-6 ${contentClassName} xl:grid-cols-[minmax(0,1fr)_440px] 2xl:grid-cols-[minmax(0,1fr)_480px]`}>
        <div className="flex h-full min-h-0 flex-col gap-6 overflow-y-auto rounded-none border border-[var(--app-border)] bg-[var(--app-panel)] p-5 sm:p-6 lg:p-8 shadow-[0_25px_80px_rgba(0,0,0,.35)]">
          <div className="session-speaker-heading flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-text-muted)]">Active speech</p>
              <h1 key={currentId} className="mt-3 flex items-center gap-3 text-2xl sm:text-xl sm:text-4xl font-semibold tracking-[-0.03em] text-[var(--app-text)]">
                <Flag countryCode={currentSpeaker?.countryCode} className="text-xl sm:text-2xl" />
                {currentSpeaker?.country ?? "No speaker selected"}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2"><span className="rounded-none border border-[var(--app-border)] bg-[var(--app-chip)] px-3 py-1.5 text-[10px] uppercase tracking-[0.22em] text-[var(--app-text-secondary)]">{activeMotion}</span>
              <EditHistoryControls edits={edits} subject="queue" /></div>
          </div>

          {linked && initialFloor && <FloorTools
            committeeId={presenterCommitteeId} floorId={floorId} initialCaucus={initialFloor.caucus}
            speechAnchor={speechAnchor} speechLength={speechLength} speaker={currentSpeaker}
            queueSize={queue.length} tool={tool} setTool={setTool}
          />}

          <div className="flex flex-1 flex-col items-center justify-center gap-12">
            <Timer
              ref={timerRef}
              initialTime={speechLength}
              initialSpeech={initialFloor?.speech}
              onNext={nextSpeaker}
              showNext
              nextDisabled={!currentSpeaker}
              onAnchorChange={(anchor, elapsed) => {
                if (linked) {
                  setSpeechAnchor(anchor);
                  publicPresenterState(presenterCommitteeId, { timer: { ...anchor, elapsed, speakerId: currentId, floorId } });
                }
                if (liveSessionId) LiveSessionService.publishTimerAnchor(liveSessionId, anchor);
              }}
            />
          </div>

          <div className="speech-summary mt-auto grid grid-cols-3 gap-5 sm:gap-4">
            <div className="rounded-none border border-[var(--app-border)] bg-[var(--app-chip)] px-6 py-4 xl:py-5 text-center">
              <p className="text-2xl sm:text-xl sm:text-4xl font-semibold">
                {estimatedMinutes} min
              </p>
              <p className="mt-2 text-[9px] uppercase tracking-[0.18em] text-[var(--app-text-muted)]">Estimated</p>
            </div>
            <div className="rounded-none border border-[var(--app-border)] bg-[var(--app-chip)] px-6 py-4 xl:py-5 text-center">
              <p className="text-2xl sm:text-xl sm:text-4xl font-semibold">
                {history.length}
              </p>
              <p className="mt-2 text-[9px] uppercase tracking-[0.18em] text-[var(--app-text-muted)]">Spoken</p>
            </div>
            <div className="rounded-none border border-[var(--app-border)] bg-[var(--app-chip)] px-6 py-4 xl:py-5 text-center">
              <p className="text-2xl sm:text-xl sm:text-4xl font-semibold">
                {Math.max(queue.length - 1, 0)}
              </p>
              <p className="mt-2 text-[9px] uppercase tracking-[0.18em] text-[var(--app-text-muted)]">Queued</p>
            </div>
          </div>
        </div>

        <Queue
          ref={queueRef}
          queue={queue}
          setQueue={changeQueue}
          onPick={linked ? () => setPickerOpen(true) : undefined}
          unspokenCount={options.length}
          suggestions={suggestions}
          selectedIndex={clampedQueueIndex}
          onSelectIndex={selectAt}
        />
      </div>

      {pickerOpen && <SpeakerPicker options={options} onClose={() => setPickerOpen(false)}
        onAdd={(speakers) => { changeQueue([...queue, ...speakers]); setPickerOpen(false); }} />}
      {linked && (
        <ShortcutLegend scopeName="speakerList" open={legendOpen} onClose={() => setLegendOpen(false)} />
      )}
    </div>
  );
}
