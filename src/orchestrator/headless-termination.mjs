import { endAlerts } from './start-backoff.mjs';

/** @import { TurnResult } from './types.d.ts' */
/** @import { OrchestratorRuntime } from './runtime.mjs' */

/**
 * Ends the alert about a child that would not stop once it is gone.
 * @param {Promise<TurnResult | null>} turn - The turn it runs
 * @param {OrchestratorRuntime} runtime - Session owner
 * @param {string} kind - The alert's kind
 */
const endOnExit = async (turn, runtime, kind) => {
  try {
    await turn;
    await endAlerts(runtime, kind, 'The old session ended');
  } catch (err) {
    runtime.log.warn({ err }, 'could not end the alert');
  }
};

/**
 * Why a stopped session may still run.
 *
 * @param {OrchestratorRuntime} runtime - Session owner
 * @returns {string} The reason, with the current time
 */
const notConfirmedDead = runtime =>
  `old session not confirmed dead since ${new Date(runtime.clock.now()).toISOString().slice(11, 16)} UTC`;

/** Tracks a single turn until close, even after its caller stops waiting. */
export class HeadlessTermination {
  controller = new AbortController();

  /** @type {number | undefined} */
  #pid;

  uncertain = false;

  /** @type {string | null} */
  error = null;

  /** @param {boolean} running - Whether a turn is preparing or running */
  halt(running) {
    if (running) {
      this.uncertain = true;
      this.controller.abort();
    }
  }

  /** @param {number} [pid] - Child whose exit is unconfirmed */
  mark = pid => {
    this.#pid = pid;
    this.uncertain = true;
  };

  /**
   * Bound the caller's wait without resolving the underlying turn.
   * @param {Promise<TurnResult | null> | null} turn - The running turn
   * @param {OrchestratorRuntime} runtime - Session owner
   * @returns {Promise<boolean>} Whether the turn ended before the deadline
   */
  async wait(turn, runtime) {
    if (!turn || this.error) {
      return !turn;
    }
    this.uncertain = true;
    this.error = notConfirmedDead(runtime);
    const deadline = Promise.withResolvers();
    const timer = setTimeout(() => deadline.resolve(false), 30_000);
    try {
      const completed = (async () => {
        await turn;
        return true;
      })();
      const stopped = await Promise.race([completed, deadline.promise]);
      if (stopped) {
        return true;
      }
    } finally {
      clearTimeout(timer);
    }
    const target = this.#pid ? `pid ${this.#pid}` : 'headless process';
    this.error = `termination failed: ${target} still alive. ${this.error}. Confirm the process is gone, then run vespiary orchestrator restart.`;
    const kind = 'orchestrator.termination_failed';
    await runtime.alert(kind, 'warn', this.error);
    void endOnExit(turn, runtime, kind);
    return false;
  }

  /**
   * Reports a command that outlived the turn. The CLI itself is gone, so the
   * next session can start. After a turn that ended by itself the command may
   * run on purpose, so only a stopped turn raises an alert.
   * @param {TurnResult} result - How the turn ended
   * @param {OrchestratorRuntime} runtime - Session owner
   */
  async ended({ leftover }, runtime) {
    if (!leftover) {
      return;
    }
    if (!this.uncertain) {
      runtime.log.warn('a command held the output of an ended headless turn');
      return;
    }
    try {
      await runtime.alert(
        'orchestrator.probe_indeterminate',
        'warn',
        `${notConfirmedDead(runtime)}: the headless turn was stopped, but a command it started may still run on node ${runtime.nodeId}. Find it and end it.`
      );
    } catch (err) {
      runtime.log.error({ err }, 'headless leftover alert failed');
    }
  }
}
