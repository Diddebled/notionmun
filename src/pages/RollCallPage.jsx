import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, X } from "lucide-react";
import Dialog from "../components/Dialog";
import EditHistoryControls from "../components/EditHistoryControls";
import useEditHistory from "../hooks/useEditHistory";
import { filterRoster } from "../utils/rosterSearch";
import AppTopBar from "../components/AppTopBar";
import DelegateRoster from "../components/DelegateRoster";
import NoCommitteeModal from "../components/NoCommitteeModal";
import ShortcutLegend from "../components/ShortcutLegend";
import ConferenceService from "../services/ConferenceService";
import { useDaisShortcuts } from "../hooks/useDaisShortcuts";
import { attendanceChanges, attendanceTarget, getDelegateState } from "../utils/attendance";
import useCloudAttendance from "../hooks/useCloudAttendance";
import useWorkspace from "../hooks/useWorkspace";

const STATES = [
  { key: "absent", label: "Absent" },
  { key: "present", label: "Present" },
  { key: "voting", label: "Present & Voting" },
];

const STATE_ORDER = STATES.map((s) => s.key);

// No wraparound (locked spec decision) - cycling stops at each end instead
// of looping back around.
function cycleState(current, direction) {
  const next = STATE_ORDER.indexOf(current) + direction;
  return next < 0 || next >= STATE_ORDER.length ? current : STATE_ORDER[next];
}

function shouldConfirmBulkChange(rosterSize, changesCount) {
  if (rosterSize < 10) return false;
  return changesCount >= Math.floor(rosterSize * 0.25);
}

function SegmentedToggle({ value, onChange, indeterminate = false, observer = false, disabled = false }) {
  return (
    <div className="attendance-toggle flex shrink-0 border border-[var(--app-border)]" role="group" aria-label="Attendance status">
      {STATES.map((state, index) => {
        const active = !indeterminate && value === state.key;
        return (
          <button
            key={state.key}
            disabled={disabled || (observer && state.key === "voting")}
            aria-pressed={active}
            onClick={() => onChange(state.key)}
            className={`px-3 py-2 text-[11px] uppercase tracking-[0.12em] transition ${
              index > 0 ? "border-l border-[var(--app-border)]" : ""
            } ${active ? "bg-[var(--app-cta-bg)] text-[var(--app-cta-text)]" : "bg-[var(--app-chip)] text-[var(--app-text-muted)] hover:bg-[var(--app-chip-active)]"}`}
          >
            {state.label}
          </button>
        );
      })}
    </div>
  );
}

export default function RollCallPage() {
  useWorkspace();
  const committee = ConferenceService.getActiveCommittee();
  const cloud = useCloudAttendance(committee);
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [pendingBulk, setPendingBulk] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [legendOpen, setLegendOpen] = useState(false);
  const filtered = Boolean(query.trim()) || status !== "all";

  // A local sorted copy, so alphabetical display here doesn't reorder the
  // roster everywhere else. Falls back to [] so the hooks below stay
  // unconditional before the `!committee` check.
  const roster = committee
    ? [...committee.delegates].sort((a, b) => (a.countryDisplay || a.country).localeCompare(b.countryDisplay || b.country))
    : [];
  const delegates = filterRoster(roster, query, status);

  const clampedIndex = delegates.length === 0 ? -1 : Math.min(selectedIndex, delegates.length - 1);
  const selectedDelegate = clampedIndex >= 0 ? delegates[clampedIndex] : null;

  // Keyboard nav (rollCall.moveUp/moveDown) can move the selection past the edge of the
  // scrollable roster without this - the row itself would still update, just silently
  // off-screen. "nearest" only scrolls the minimum needed to reveal it, so it doesn't yank
  // the list around when the row's already visible.
  const rowRefs = useRef([]);
  useEffect(() => {
    rowRefs.current[clampedIndex]?.scrollIntoView({ block: "nearest" });
  }, [clampedIndex, selectedDelegate?.id]);

  function applyStates(states) {
    const ids = ConferenceService.setAttendanceStates(states);
    if (ids.length) cloud.sync(ids);
  }

  // Do not overwrite a different status received from another chair.
  function unchanged(expected) {
    return roster.filter((d) => expected.get(d.id) === getDelegateState(d));
  }

  const edits = useEditHistory((states, expected) => {
    applyStates(new Map(unchanged(expected).map(({ id }) => [id, states.get(id)])));
  });

  function commit({ before, nextState }) {
    setPendingBulk(null);
    const rows = unchanged(before);
    if (!rows.length) return;
    const after = new Map(rows.map((d) => [d.id, attendanceTarget(d, nextState)]));
    edits.record(new Map(rows.map((d) => [d.id, before.get(d.id)])), after);
    applyStates(after);
  }

  function requestChange(nextState, rows = delegates) {
    const changes = attendanceChanges(rows, nextState);
    if (!changes.length) return;
    const before = new Map(changes.map(({ id, previousState }) => [id, previousState]));
    const edit = { before, nextState };
    if (shouldConfirmBulkChange(roster.length, changes.length)) setPendingBulk(edit);
    else commit(edit);
  }

  function applySelected(state) {
    if (selectedDelegate) requestChange(state, [selectedDelegate]);
  }

  useDaisShortcuts(
    "rollCall",
    pendingBulk ? {
      "rollCall.confirmModal": (event) => {
        if (event.key === "Enter" && event.target.tagName === "BUTTON") event.target.click();
        else commit(pendingBulk);
      },
      "rollCall.cancelModal": () => setPendingBulk(null),
    } : {
      "rollCall.moveUp": () => setSelectedIndex(Math.max(0, clampedIndex - 1)),
      "rollCall.moveDown": () => setSelectedIndex(Math.max(0, Math.min(delegates.length - 1, clampedIndex + 1))),
      "rollCall.cycleNext": () =>
        selectedDelegate && applySelected(cycleState(getDelegateState(selectedDelegate), 1)),
      "rollCall.cyclePrev": () =>
        selectedDelegate && applySelected(cycleState(getDelegateState(selectedDelegate), -1)),
      "rollCall.setAbsent": () => applySelected("absent"),
      "rollCall.setPresent": () => applySelected("present"),
      "rollCall.setPresentVoting": () => applySelected("voting"),
      "rollCall.bulkPresent": () => requestChange("present"),
      "global.undo": edits.undo,
      "rollCall.redo": edits.redo,
      "global.legend": () => setLegendOpen((open) => !open),
      "global.viewSpeakerList": () => navigate("/session"),
      "global.viewMotions": () => navigate("/motion"),
      "global.viewGeneralVoting": () => navigate("/vote"),
    },
    { active: Boolean(committee) }
  );

  if (!committee) return <NoCommitteeModal />;

  const rosterSize = roster.length;
  const presentCount = roster.filter((d) => d.present).length;
  const votingCount = roster.filter((d) => d.present && d.voting).length;

  const delegateStates = delegates.map(getDelegateState);
  const everyoneUniform = delegateStates.length > 0 && delegateStates.every((s) => s === delegateStates[0]);
  const everyoneState = everyoneUniform ? delegateStates[0] : null;

  const pendingLabel = pendingBulk && STATES.find((s) => s.key === pendingBulk.nextState)?.label;

  return (
    <div className="app-shell min-h-screen bg-[var(--app-bg)] text-[var(--app-text)]">
      <AppTopBar
        committeeLabel={committee?.committee ?? committee?.id}
        onShowShortcuts={() => setLegendOpen(true)}
      />
      <div className="mx-auto max-w-3xl p-8">
        {cloud.status && <div role="status" className="notice">{cloud.status}{cloud.connected && <button className="quiet-button" onClick={cloud.disconnect}>Use local attendance</button>}</div>}
        {cloud.error && <p role="alert" className="notice error">{cloud.error}</p>}

        <div className="mb-4 flex flex-wrap items-center gap-5 border border-[var(--app-border)] bg-[var(--app-panel)] p-5">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-[var(--app-text-muted)]">Present</p>
            <p key={presentCount} className="rollcall-total mt-1 text-2xl font-light">{presentCount} <span className="text-sm text-[var(--app-text-faint)]">/ {rosterSize}</span></p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-[var(--app-text-muted)]">Voting</p>
            <p key={votingCount} className="rollcall-total mt-1 text-2xl font-light">{votingCount} <span className="text-sm text-[var(--app-text-faint)]">/ {rosterSize}</span></p>
          </div>
          <div>
            <p className="text-xs uppercase text-[var(--app-text-muted)]">Absent</p>
            <p key={rosterSize - presentCount} className="rollcall-total mt-1 text-2xl font-light">{rosterSize - presentCount}</p>
          </div>
          <div className="ml-auto"><EditHistoryControls edits={edits} subject="attendance" /></div>
        </div>

        <div className="rollcall-tools">
          <label>
            <Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Search roster" placeholder="Country, delegate or school"
              value={query} onChange={(e) => { setQuery(e.target.value); setSelectedIndex(0); }} />
          </label>
          <select aria-label="Filter attendance" value={status} onChange={(e) => { setStatus(e.target.value); setSelectedIndex(0); }}>
            <option value="all">All statuses</option>
            <option value="absent">Absent</option>
            <option value="present">Present only</option>
            <option value="voting">Present &amp; Voting</option>
          </select>
          <button className="icon-button" disabled={!filtered} title="Clear filters" aria-label="Clear filters"
            onClick={() => { setQuery(""); setStatus("all"); setSelectedIndex(0); }}><X size={16} /></button>
        </div>

        <div className="border border-[var(--app-border)] bg-[var(--app-panel)]">

          <div className="rollcall-everyone flex items-center justify-between border-b border-[var(--app-border)] bg-[var(--app-chip)] px-5 py-4">
            <span aria-live="polite" className="text-sm font-medium text-[var(--app-text-secondary)]">
              {filtered ? `Showing ${delegates.length} of ${rosterSize}` : `Everyone (${rosterSize})`}
            </span>
            <SegmentedToggle value={everyoneState} disabled={!delegates.length} indeterminate={!everyoneUniform} onChange={requestChange} />
          </div>

          <DelegateRoster
            delegates={delegates}
            emptyMessage={filtered ? "No delegates match these filters." : undefined}
            selectedIndex={clampedIndex}
            onSelectIndex={setSelectedIndex}
            rowRefs={rowRefs}
            renderRight={(delegate) => (
              <SegmentedToggle value={getDelegateState(delegate)} observer={delegate.observer} onChange={(state) => requestChange(state, [delegate])} />
            )}
          />
        </div>

      </div>

      {pendingBulk && (
        <Dialog title={filtered ? "Apply to matching delegates?" : "Apply to everyone?"} onClose={() => setPendingBulk(null)}>
            <p className="mt-4 text-sm text-[var(--app-text-secondary)]">
              Mark <strong>{pendingBulk.before.size}</strong> delegates as <strong>{pendingLabel}</strong>.
              {pendingBulk.nextState === "voting" && " Observers will be marked present only."}
            </p>

            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setPendingBulk(null)}
                className="flex-1 border border-[var(--app-border)] px-4 py-2.5 text-sm text-[var(--app-text-muted)] transition hover:bg-[var(--app-chip)]"
              >
                Cancel
              </button>
              <button
                autoFocus
                onClick={() => commit(pendingBulk)}
                className="flex-1 border border-[var(--app-border)] bg-[var(--app-cta-bg)] px-4 py-2.5 text-sm font-medium text-[var(--app-cta-text)] transition hover:bg-[var(--app-cta-hover)]"
              >
                Confirm
              </button>
            </div>
        </Dialog>
      )}

      <ShortcutLegend scopeName="rollCall" open={legendOpen} onClose={() => setLegendOpen(false)} />
    </div>
  );
}
