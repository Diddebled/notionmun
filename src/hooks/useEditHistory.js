import { useState } from "react";

// Only the open view keeps undo records. The underlying edits still persist.
export default function useEditHistory(restore) {
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);

  function record(before, after) {
    setPast([...past.slice(-49), { before, after }]);
    setFuture([]);
  }

  function undo() {
    const edit = past.at(-1);
    if (!edit) return;
    restore(edit.before, edit.after);
    setPast(past.slice(0, -1));
    setFuture([...future, edit]);
  }

  function redo() {
    const edit = future.at(-1);
    if (!edit) return;
    restore(edit.after, edit.before);
    setPast([...past, edit]);
    setFuture(future.slice(0, -1));
  }

  return { record, undo, redo, canUndo: past.length > 0, canRedo: future.length > 0 };
}
