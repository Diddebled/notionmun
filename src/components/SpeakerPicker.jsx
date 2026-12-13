import { useState } from "react";
import Dialog from "./Dialog";
import Flag from "./Flag";
import { matchSpeakers } from "../utils/speakersQueue";

export default function SpeakerPicker({ options, onAdd, onClose }) {
  const [selected, setSelected] = useState([]);
  const [query, setQuery] = useState("");
  const visible = matchSpeakers(options, query);
  const byId = new Map(options.map((s) => [s.id, s]));
  const chosen = selected.map((id) => byId.get(id)).filter(Boolean);

  function toggle(id) {
    setSelected((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  return (
    <Dialog title="Not yet spoken" onClose={onClose}>
      <input className="speaker-search" type="search" aria-label="Search unspoken delegations"
        placeholder="Country or code" value={query} onChange={(event) => setQuery(event.target.value)} />
      <div className="speaker-options">
        {visible.map((s) => {
          const position = chosen.findIndex((item) => item.id === s.id);
          return (
            <label key={s.id}>
              <input type="checkbox" checked={position >= 0} onChange={() => toggle(s.id)} />
              <Flag countryCode={s.code} />
              {s.name}
              {position >= 0 && <span aria-label={`Position ${position + 1}`}>{position + 1}</span>}
            </label>
          );
        })}
        {!visible.length && <p className="py-5 text-sm text-[var(--app-text-muted)]">
          {options.length ? "No matching delegations." : "No remaining delegations to add."}
        </p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <button className="quiet-button" onClick={onClose}>Cancel</button>
        <button className="primary-button" disabled={!chosen.length}
          onClick={() => onAdd(chosen.map(({ id, name, code }) => ({ id, country: name, countryCode: code })))}>
          Add to queue ({chosen.length})
        </button>
      </div>
    </Dialog>
  );
}
