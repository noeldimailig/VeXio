// Undo/redo snapshots. Consecutive edits with the same op (e.g. dragging a slider)
// collapse into one step so undo does not replay every input event.
export function createHistory(limit = 80, coalesceMs = 700) {
  let current = null;
  let currentKey = '';
  let lastOp = null;
  let lastAt = 0;
  const undoStack = [];
  const redoStack = [];
  const keyOf = (v) => JSON.stringify(v);

  function reset(snap) {
    current = snap == null ? null : structuredClone(snap);
    currentKey = current == null ? '' : keyOf(current);
    lastOp = null;
    lastAt = 0;
    undoStack.length = 0;
    redoStack.length = 0;
  }

  function record(snap, op = null, now = Date.now()) {
    const next = structuredClone(snap);
    const nextKey = keyOf(next);
    if (nextKey === currentKey) return false;
    if (op && op === lastOp && now - lastAt < coalesceMs && current != null) {
      current = next;
      currentKey = nextKey;
      redoStack.length = 0;
      lastAt = now;
      return true;
    }
    if (current != null) {
      undoStack.push(current);
      if (undoStack.length > limit) undoStack.shift();
    }
    current = next;
    currentKey = nextKey;
    lastOp = op;
    lastAt = now;
    redoStack.length = 0;
    return true;
  }

  function undo() {
    if (!undoStack.length) return null;
    redoStack.push(current);
    current = undoStack.pop();
    currentKey = keyOf(current);
    lastOp = null;
    return structuredClone(current);
  }

  function redo() {
    if (!redoStack.length) return null;
    undoStack.push(current);
    current = redoStack.pop();
    currentKey = keyOf(current);
    lastOp = null;
    return structuredClone(current);
  }

  return {
    reset,
    record,
    undo,
    redo,
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0
  };
}
