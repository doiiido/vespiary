import { identity, distinct } from './model-identity.mjs';

/** @import { Job } from '#services/types.d.ts' */
/** @import { Entry } from './types.d.ts' */

/** @param {Job} job - Agent or review
 * @returns {string|undefined} The release that its usage names */
function release({ provider, metadata }) {
  const reported = metadata.reportedModel;
  const name =
    typeof reported === 'string'
      ? identity(`${provider}:${reported}`)
      : undefined;
  return name && /\d/.test(name) ? name : undefined;
}

/** A queue fix resolves conflicts that nobody reviewed, so a standing grant
 * takes it only if usage shows that another model reviewed every writer.
 * @param {(id: string) => Promise<Job>} get - Job lookup
 * @param {Job} job - Reviewed work
 * @param {Job} review - Its approval
 * @returns {Promise<Entry['mergeFix']>} Nothing for work outside a queue fix */
export async function fixLineage(get, job, review) {
  if (!job.metadata.mergeFix) {
    return;
  }
  const reviewer = release(review);
  let work = job;
  const seen = new Set();
  while (work.metadata.mergeFix && !seen.has(work.id)) {
    seen.add(work.id);
    const writer = release(work);
    if (!reviewer || !writer || !distinct(reviewer, writer)) {
      return 'unconfirmed';
    }
    if (!work.parentId) {
      break;
    }
    try {
      work = await get(work.parentId);
    } catch {
      return 'unconfirmed';
    }
  }
  return 'independent';
}
