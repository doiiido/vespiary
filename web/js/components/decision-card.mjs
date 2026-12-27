import { useLayoutEffect, useRef, useState } from 'preact/hooks';

import { DEADLINE_TICK_MS } from '../lib/constants.mjs';
import { isShort, mayChoose, optionLabel } from '../lib/decision-options.mjs';
import { html } from '../lib/html.mjs';
import { isQuoted } from '../lib/landing-change.mjs';
import { decisionDraft } from '../lib/request-drafts.mjs';
import { toastError } from '../lib/toast.mjs';
import { useApprovalDetail, useOpened } from '../lib/use-approval-detail.mjs';
import { useTick } from '../lib/use-poll.mjs';
import { ApprovalRow } from './approval-card.mjs';
import { ActionButton } from './buttons/action-button.mjs';
import {
  ChoiceForm,
  ChooseButton,
  Consequences,
  useChoiceList,
} from './decision-choices.mjs';
import { QuotedText } from './landing-change.mjs';
import { ClampedMarkdown, Markdown } from './markdown.mjs';
import { NoteDialog } from './note-dialog.mjs';
import { SplitButton } from './split-button.mjs';
import { Badge } from './ui/badge.mjs';

/** @import { OpenOne } from '../lib/use-approval-detail.mjs' */
/** @import { Markup } from '../types.d.ts' */
/** @import { DecisionDetail, DecisionOption } from '../lib/decision-options.mjs' */
/** @typedef {(option: DecisionOption, note: string) => Promise<boolean>} ChooseOption */

const stateLabels = new Map([
  ['approved', 'Answered'],
  ['expired', 'Expired'],
  ['cancelled', 'Withdrawn'],
]);

/**
 * @param {{state:string,detail:DecisionDetail}} props - Current decision and selection
 * @returns {Markup} Markup for the markdown, or no content when hidden.
 */
const Outcome = ({ state, detail }) => {
  if (state === 'pending') {
    return html`<p class="small decision-text">
      On expiry,
      ${detail.default ? html`<strong>${detail.default}</strong> is selected.` : 'the decision closes without a selection.'}
    </p>`;
  }
  const unanswered =
    state === 'expired' ? 'Expired without a selection.' : 'Withdrawn.';
  return html`<p class="decision-text">
      <strong
        >${detail.choice ? `Selected: ${detail.choice}` : unanswered}</strong
      >
    </p>
    ${
      detail.note
        ? html`<p class="small">Note</p>
            ${detail.landing ? html`<p class="data-string">${detail.note}</p>` : html`<${Markdown} source=${detail.note} />`}`
        : null
    }`;
};

/** One of the short choices: pressing it sends what is attached, its menu
 * writes a note first.
 * @param {{option:DecisionOption, label:string, primary:boolean, choose?:(option:DecisionOption)=>Promise<void>, write:(option:DecisionOption)=>void, disabled:boolean, denied?:string|null}} props - The choice, its name and what presses do
 * @returns {Markup} Markup for the button.
 */
const ShortChoice = ({
  option,
  label,
  primary,
  choose,
  write,
  disabled,
  denied,
}) => {
  if (denied) {
    return html`<${ActionButton} class="small" denied=${denied}>${label}<//>`;
  }
  return html`<${SplitButton}
    label=${label}
    menuLabel=${`More ways to choose ${label}`}
    variant=${primary ? 'primary' : 'secondary'}
    small
    title=${option.consequence}
    disabled=${disabled}
    menuDisabled=${disabled}
    onClick=${() => choose?.(option)}
    menu=${html`<button
      type="button"
      class="small ghost"
      onClick=${() => write(option)}
    >
      Continue with a note
    </button>`}
    >${label}<//
  >`;
};

/**
 * @param {{detail:DecisionDetail, main:boolean, quoted:boolean, hasNote:boolean, choose?:(option:DecisionOption)=>Promise<void>, write:(option:DecisionOption)=>void, disabled:boolean, denied?:string|null, landingDenied?:string}} props - Short choices, whether the request is open and whether this person may land it
 * @returns {Markup} Markup for the action buttons, or no content when hidden.
 */
const Options = ({ detail, main, quoted, hasNote, landingDenied, ...act }) => {
  const options = detail.options.filter(({ action }) =>
    mayChoose(landingDenied, action?.type)
  );
  if (!options.length) {
    return null;
  }
  return html`<div
    class="row approval-actions decision-actions control-row"
    data-size="small"
  >
    ${hasNote && html`<span class="small">Note attached</span>`}
    ${options.map(
      option =>
        html`<${ShortChoice}
          key=${option.label}
          ...${act}
          option=${option}
          label=${optionLabel(option, quoted)}
          primary=${main && detail.recommendation === option.label}
        />`
    )}
  </div>`;
};

/** How an ended request reads in its row; a passed deadline says it already.
 * @param {{state:string}} props - The request's state
 * @returns {Markup} Markup for the badge, or no content.
 */
const Ended = ({ state }) =>
  state !== 'pending' &&
  state !== 'expired' &&
  html`<${Badge} plain>${stateLabels.get(state)}<//>`;

/** The row's way to answer: the button to the list, the short choices, or how
 * it ended.
 * @param {{state:string, list:false|undefined|'' | {of:string,expanded:boolean,onOpen:()=>void}, buttons:false|undefined|'' | Omit<Parameters<typeof Options>[0],'hasNote'|'denied'>, hasNote:boolean, denied?:string|null}} props - What this person may do now
 * @returns {Markup} Markup for the actions.
 */
const RowActions = ({ state, list, buttons, hasNote, denied }) => {
  if (list) {
    return html`<${ChooseButton}
      ...${list}
      hasNote=${hasNote}
      denied=${denied}
    />`;
  }
  if (buttons) {
    return html`<${Options}
      ...${buttons}
      hasNote=${hasNote}
      denied=${denied}
    />`;
  }
  return html`<${Ended} state=${state} />`;
};

/** What is being decided, and how it was if it has ended.
 * @param {{approval:any, quoted:boolean, waiting:Markup|null}} props - The request, who worded it and what shows until its text is there
 * @returns {Markup} Markup for the context and outcome.
 */
const Asked = ({ approval, quoted, waiting }) => {
  const { detail, state } = approval;
  return html`${waiting ?? (quoted ? html`<${QuotedText} text=${detail.context} />` : html`<${ClampedMarkdown} body=${detail.context} />`)}
    ${detail.detected ? html`<p class="muted small">Created from the orchestrator’s message.</p>` : null}
    <${Outcome} state=${state} detail=${detail} />`;
};

/** The open request's choices: the list to pick from, or what each short
 * choice does.
 * @param {{approval:any, body:{current:HTMLDivElement|null}, list:unknown, choose:(option:DecisionOption)=>Promise<void>, write:(option:DecisionOption)=>void, quoted:boolean, denied?:string|null, landingDenied?:string}} props - The request and what this person may do with it
 * @returns {Markup} Markup for the choices.
 */
const Answer = ({ approval, body, list, ...props }) => {
  const { detail } = approval;
  if (list) {
    return html`<div ref=${body}>
      <${ChoiceForm} ...${props} detail=${detail} />
    </div>`;
  }
  return (
    approval.state === 'pending' &&
    html`<${Consequences} detail=${detail} quoted=${props.quoted} />`
  );
};

/**
 * @param {ChooseOption|undefined} onChoose - Sends a choice
 * @param {() => void} discard - Drops the draft once an answer is sent
 * @returns {{choose:(option:DecisionOption, note?:string)=>Promise<void>, busy:boolean}} What a choice does and whether one is being sent
 */
const useChoose = (onChoose, discard) => {
  const [busy, setBusy] = useState(false);
  /** @param {DecisionOption} option - Choice activated by the owner
   * @param {string} [note] - The note written for it */
  const choose = async (option, note = '') => {
    setBusy(true);
    try {
      const submitted = await onChoose?.(option, note);
      if (submitted) {
        discard();
      }
    } finally {
      setBusy(false);
    }
  };
  return { choose, busy };
};

/** The note of one request, written in its dialog. The draft stays until the
 * card closes, as long as no answer took it.
 * @param {string} ref - The request
 * @param {boolean} opened - Whether its card is open
 * @param {ChooseOption|undefined} onChoose - Sends a choice
 * @param {boolean} quoted - Whether the orchestrator worded the landing request
 * @returns {{choose:(option:DecisionOption)=>Promise<void>, busy:boolean, note:string, write:(option:DecisionOption)=>void, dialog:Markup|null}} What sends a choice, what writes its note and the dialog for it
 */
const useNotedChoice = (ref, opened, onChoose, quoted) => {
  const { text: note, setText, discard } = decisionDraft(ref);
  const { choose, busy } = useChoose(onChoose, discard);
  const [writing, write] = useState(/** @type {DecisionOption|null} */ (null));
  const wasOpen = useRef(opened);
  useLayoutEffect(() => {
    if (wasOpen.current && !opened) {
      discard();
    }
    wasOpen.current = opened;
  }, [opened]);
  /** Go on to the confirmation with what was written. */
  const send = async () => {
    const option = writing;
    write(null);
    if (!option) {
      return;
    }
    try {
      await choose(option, note);
    } catch (error) {
      toastError(error);
    }
  };
  const dialog =
    writing &&
    html`<${NoteDialog}
      title=${optionLabel(writing, quoted)}
      note=${note}
      onInput=${setText}
      onSubmit=${send}
      onClose=${() => write(null)}
    />`;
  /** @param {DecisionOption} option - A choice
   * @returns {Promise<void>} Sends it with the attached note */
  const chooseNoted = option => choose(option, note);
  return { choose: chooseNoted, busy, note, write, dialog };
};

/**
 * @param {any} approval - The request
 * @param {ChooseOption|undefined} onChoose - Sends a choice
 * @param {string|null|undefined} denied - Why this person cannot decide anything
 * @returns {{answerable:boolean, landingDenied?:string}} Whether it still takes
 * an answer and why this person may not approve its landing
 */
const standing = (approval, onChoose, denied) => {
  const answerable =
    approval.state === 'pending' &&
    approval.expiresAt > Date.now() &&
    Boolean(onChoose);
  return {
    answerable,
    landingDenied: answerable && !denied ? approval.landingDenied : undefined,
  };
};

/** @param {{approval: any, check?:Markup, onChoose?: ChooseOption, denied?:string|null, list?:OpenOne, startOpen?:boolean}} props - Decision and answer controls
 * @returns {Markup} Approval card with its choices and, on request, a note
 */
export const DecisionCard = ({
  approval: listed,
  check,
  onChoose,
  denied,
  ...place
}) => {
  useTick(DEADLINE_TICK_MS);
  const [opened, toggle] = useOpened(listed.id, place);
  const { approval, waiting } = useApprovalDetail(listed, opened);
  const { body, openList } = useChoiceList(opened, toggle);
  const { detail } = /** @type {{detail:DecisionDetail}} */ (approval);
  const quoted = isQuoted(approval);
  const { choose, busy, note, write, dialog } = useNotedChoice(
    approval.ref,
    opened,
    onChoose,
    quoted
  );
  const { answerable, landingDenied } = standing(approval, onChoose, denied);
  const isList = answerable && !isShort(detail.options, quoted);
  const hasNote = !denied && !!note.trim();
  const list = { of: approval.ref, expanded: opened, onOpen: openList };
  const act = { quoted, choose, write, denied, landingDenied };
  const aside =
    approval.state === 'pending' &&
    html`<${Answer}
      ...${act}
      approval=${approval}
      body=${body}
      list=${isList}
    />`;
  return html`<${ApprovalRow}
      approval=${approval}
      check=${check}
      title=${approval.summary}
      actions=${html`<${RowActions}
        state=${approval.state}
        list=${isList && list}
        buttons=${answerable && !isList && { ...act, detail, main: opened, disabled: busy }}
        hasNote=${hasNote}
        denied=${denied}
      />`}
      reason=${landingDenied}
      expanded=${opened}
      onToggle=${toggle}
      aside=${aside}
    >
      <${Asked} approval=${approval} quoted=${quoted} waiting=${waiting} /> <//
    >${dialog}`;
};
