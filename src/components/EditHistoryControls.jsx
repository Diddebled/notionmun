import { Redo2, Undo2 } from "lucide-react";

export default function EditHistoryControls({ edits, subject }) {
  const undo = `Undo ${subject} change`;
  const redo = `Redo ${subject} change`;
  return (
    <div className="flex gap-1" onKeyDown={(event) => {
      if (event.key === "Enter" || event.key === " ") event.stopPropagation();
    }}>
      <button className="icon-button" disabled={!edits.canUndo} aria-label={undo} title={undo} onClick={edits.undo}><Undo2 size={17} /></button>
      <button className="icon-button" disabled={!edits.canRedo} aria-label={redo} title={redo} onClick={edits.redo}><Redo2 size={17} /></button>
    </div>
  );
}
