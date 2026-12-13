import { Component, createRef } from "react";

const easing = "cubic-bezier(.22,.72,.25,1)";

// Measure immediately before React moves the keyed rows. This includes any
// motion still in progress, so rapid reorders start where the rows are now.
export default class QueueList extends Component {
  list = createRef();
  exits = createRef();
  moves = new Map();

  getSnapshotBeforeUpdate(previous) {
    if (previous.queue === this.props.queue) return null;
    const list = this.list.current;
    if (!list.animate || document.documentElement.dataset.appReducedMotion === "true" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
    const bounds = list.getBoundingClientRect();
    const rows = new Map();
    for (const row of list.children) {
      if (!row.classList.contains("queue-entry")) continue;
      const rect = row.getBoundingClientRect();
      rows.set(row, { top: rect.top - bounds.top, height: rect.height, width: rect.width });
    }
    return rows;
  }

  componentDidUpdate(previous, _, before) {
    if (previous.queue === this.props.queue) return;
    this.stopMoves();
    this.exits.current.replaceChildren();
    if (!before) return;

    const list = this.list.current;
    const bounds = list.getBoundingClientRect();
    const moves = [];
    for (const row of list.children) {
      const old = before.get(row);
      if (!old) continue;
      before.delete(row);
      const rect = row.getBoundingClientRect();
      const top = rect.top - bounds.top;
      const delta = old.top - top;
      if (Math.abs(delta) < 1 || Math.min(top, old.top) >= bounds.height ||
          Math.max(top + rect.height, old.top + old.height) <= 0) continue;
      // Long jumps only travel as far as the edge of the visible list.
      const from = Math.min(bounds.height, Math.max(-old.height, old.top)) - top;
      const to = Math.min(bounds.height, Math.max(-rect.height, top)) - top;
      moves.push({ row, from, to });
    }

    for (const { row, from, to } of moves) {
      const move = row.animate(
        [{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }],
        { id: "queue-move", duration: 245, easing }
      );
      this.moves.set(row, move);
      move.onfinish = () => {
        if (this.moves.get(row) === move) this.moves.delete(row);
      };
    }

    // A departing row is visual only. Its real controls and timer are gone
    // immediately, and the fading copy cannot affect scrolling or focus.
    for (const [row, { top, height, width }] of before) {
      if (top >= bounds.height || top + height <= 0) continue;
      const copy = row.cloneNode(true);
      copy.classList.replace("queue-entry", "queue-exit");
      Object.assign(copy.style, { position: "absolute", top: `${top}px`, width: `${width}px` });
      this.exits.current.append(copy);
      const exit = copy.animate(
        [{ opacity: 1 }, { opacity: 0, transform: "translateX(-22px)" }],
        { duration: 140, easing, fill: "forwards" }
      );
      exit.onfinish = () => copy.remove();
    }
  }

  stopMoves() {
    for (const move of this.moves.values()) move.cancel();
    this.moves.clear();
  }

  componentWillUnmount() {
    this.stopMoves();
  }

  render() {
    return (
      <div className="relative mt-6 flex min-h-0 flex-1 flex-col">
        <div ref={this.list} className="queue-list min-h-0 flex-1 overflow-y-auto space-y-3 pr-1">
          {this.props.children}
        </div>
        <div ref={this.exits} inert aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" />
      </div>
    );
  }
}
