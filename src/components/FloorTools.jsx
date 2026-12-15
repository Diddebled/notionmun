import { useEffect, useRef, useState } from "react";
import { NotebookPen, Pause, Play, Plus, Timer, TimerReset } from "lucide-react";
import ConferenceService from "../services/ConferenceService";
import { publicPresenterState } from "../services/desk";
import { caucusCapacity, changeCaucus, newCaucus, remaining } from "../utils/floorClock";
import { formatTime } from "../utils/formatTime";
import Dialog from "./Dialog";
import "../floor.css";

function ClockSetup({ duration, onSave, onClose }) {
  const [minutes, setMinutes] = useState(Math.floor((duration || 600) / 60));
  const [seconds, setSeconds] = useState((duration || 600) % 60);
  const total = Number(minutes) * 60 + Number(seconds);
  return <Dialog title="Caucus clock" onClose={onClose}>
    <form className="desk-form" onSubmit={(event) => { event.preventDefault(); if (total > 0) onSave(total); }}>
      <div className="floor-presets" role="group" aria-label="Caucus duration">
        {[5, 10, 15, 20].map((m) => <button type="button" key={m} className="quiet-button"
          aria-pressed={total === m * 60} onClick={() => { setMinutes(m); setSeconds(0); }}>{m} min</button>)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label>Minutes<input type="number" required min="0" max="999" value={minutes}
          onChange={(event) => setMinutes(event.target.value)} /></label>
        <label>Seconds<input type="number" required min="0" max="59" value={seconds}
          onChange={(event) => setSeconds(event.target.value)} /></label>
      </div>
      <div className="desk-actions justify-end">
        {duration > 0 && <button type="button" className="quiet-button" onClick={() => onSave(0)}>Remove clock</button>}
        <button type="submit" className="primary-button" disabled={!total}>
          <TimerReset size={16} />{duration ? "Reset clock" : "Set clock"}
        </button>
      </div>
    </form>
  </Dialog>;
}

function ChairNotes({ speaker, onClose }) {
  const committee = ConferenceService.getActiveCommittee();
  const [notes, setNotes] = useState(committee.chairNotes || "");
  const field = useRef(null);
  const stamp = () => `${notes && !notes.endsWith("\n") ? "\n" : ""}[${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}] ${speaker?.country || "Floor"}: `;

  function save(text) {
    committee.chairNotes = text;
    setNotes(text);
    ConferenceService.persist();
  }

  return <Dialog title="Chair's notebook" onClose={onClose}>
    <div className="desk-form">
      <textarea ref={field} autoFocus aria-label="Chair's notes" rows={8} maxLength={8000}
        value={notes} onChange={(event) => save(event.target.value)} />
      <div className="desk-actions justify-between">
        <button className="quiet-button" disabled={notes.length + stamp().length > 8000}
          onClick={() => {
            const next = notes + stamp();
            save(next);
            requestAnimationFrame(() => {
              field.current?.focus();
              field.current?.setSelectionRange(next.length, next.length);
            });
          }}><Plus size={15} />{speaker ? "Stamp speaker" : "Timestamp"}</button>
        <button className="primary-button" onClick={onClose}>Done</button>
      </div>
    </div>
  </Dialog>;
}

export default function FloorTools({ committeeId, floorId, initialCaucus, speechAnchor, speechLength, speaker, queueSize, tool, setTool }) {
  const [clock, setClock] = useState(initialCaucus);
  const [now, setNow] = useState(Date.now);
  const enabled = clock.duration > 0;
  const seconds = Math.max(0, remaining(clock, now));
  const running = clock.running && seconds > 0;
  const speechLeft = speechAnchor ? remaining(speechAnchor, now) : speechLength;
  const { slots, overflow, short } = caucusCapacity(seconds, speechLeft, speechLength, queueSize);

  useEffect(() => {
    publicPresenterState(committeeId, { caucus: { ...clock, floorId } });
  }, [clock, committeeId, floorId]);

  useEffect(() => {
    if (!enabled || (!running && !speechAnchor?.running)) return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [enabled, running, speechAnchor?.running]);

  function change(action) {
    const time = Date.now();
    setNow(time);
    setClock(changeCaucus(clock, action, time));
  }

  const toggle = running ? "Pause caucus" : "Start caucus";
  return <>
    <div className="floor-tools" onKeyDown={(e) => {
      if (e.key === "Enter" || e.key === " ") e.stopPropagation();
    }}>
      {enabled ? <>
        <button className="floor-clock" data-urgent={seconds <= 60} title="Edit caucus clock" aria-label="Edit caucus clock"
          onClick={() => setTool("clock")}>
          <Timer size={17} /><span>Caucus</span><strong>{formatTime(Math.ceil(seconds))}</strong>
        </button>
        <div className="floor-clock-actions">
          <button className="icon-button" disabled={!seconds} aria-label={toggle} title={toggle} onClick={() => change("toggle")}>
            {running ? <Pause size={16} /> : <Play size={16} />}
          </button>
          <button className="quiet-button" aria-label="Extend caucus by one minute" title="Extend caucus by one minute"
            onClick={() => change("extend")}>+1 min</button>
        </div>
        <div className="floor-capacity" role="status" data-urgent={short || overflow > 0 || !seconds}>
          {!seconds ? "Time elapsed" : short ? "Current speech exceeds remaining time" :
            `${slots} ${speaker ? "more " : ""}full ${slots === 1 ? "speech" : "speeches"}`}
          {overflow > 0 && seconds > 0 && <span> · {overflow} over capacity</span>}
        </div>
      </> : <button className="quiet-button" onClick={() => setTool("clock")}><Timer size={16} />Caucus clock</button>}
      <button className="icon-button floor-notes" aria-label="Chair's notebook" title="Chair's notebook" onClick={() => setTool("notes")}>
        <NotebookPen size={17} />
      </button>
    </div>
    {tool === "clock" && <ClockSetup duration={clock.duration} onClose={() => setTool(null)}
      onSave={(duration) => { setClock(newCaucus(duration)); setNow(Date.now()); setTool(null); }} />}
    {tool === "notes" && <ChairNotes speaker={speaker} onClose={() => setTool(null)} />}
  </>;
}
