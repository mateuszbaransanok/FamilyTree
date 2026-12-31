// Undo and redo in edit mode. Every action is one step back, also inside the open card, whose changes are not on the list to save yet.
import { copyDraft, isChanged, sameDraft } from '../person/draft.js';

const isSame = (a, b) =>
  a.steps.length === b.steps.length && a.steps.at(-1) === b.steps.at(-1) && sameDraft(a.draft, b.draft);

/** The present state of editing. */
export const stateOf = ({ store, draft, selected }) => ({
  steps: [...store.steps],
  files: store.shown,
  draft: draft?.isNew || isChanged(draft) ? copyDraft(draft) : null,
  about: [draft?.id ?? selected].filter(Boolean),
});

/** A state: { steps, files, draft, about }. `draft`: the open card, if anything in it was changed, `about`: IDs of the person changed, `left`: the card whose changes went to the list last. */
export class EditHistory {
  constructor(files) {
    this.now = { steps: [], files, draft: null, about: [] };
    this.past = [];
    this.future = [];
    this.action = null;
  }

  /** Everything done within one `action`, such as typing in one field, is undone together. */
  record(state, action) {
    if (this.now.draft && state.draft?.id !== this.now.draft.id) this.leaveCard(state);
    if (isSame(this.now, state)) return;
    if (action && action === this.action) {
      this.now = state;
      if (isSame(this.past.at(-1), state)) this.dropLast();
      return;
    }
    this.past.push(this.now);
    this.now = state;
    this.future = [];
    this.action = action;
  }

  /** The same moment of editing, written down differently. */
  replace(state) {
    this.now = state;
    this.action = null;
  }

  dropLast() {
    this.now = this.past.pop();
    this.action = null;
  }

  /** Not an action by itself: the changes of the card either went to the list to save or came to nothing. */
  leaveCard(state) {
    const { draft, steps, about } = this.now;
    if (state.steps.length > steps.length)
      this.now = { ...state, draft: null, left: draft, about: [...about, ...state.about] };
    else while (this.now.draft?.id === draft.id) this.dropLast();
  }

  /** Returns the state to go back to, together with the person whose change is taken back. `between`: the earlier and the later state. */
  undo() {
    const undone = this.now;
    this.future.push(undone);
    this.dropLast();
    return { ...this.now, about: [...undone.about, ...this.now.about], between: [this.now, undone] };
  }

  redo() {
    const before = this.now;
    this.past.push(before);
    this.now = this.future.pop();
    this.action = null;
    return { ...this.now, between: [before, this.now] };
  }
}
