import assert from 'node:assert/strict';
import { it } from 'node:test';

import { applySeed } from '#config/seed.mjs';
import { createTestServices } from '#test/services.mjs';

import { exportSeed, parseSeedDocument } from '../settings-export.mjs';

/** @import { Services } from '#services/types.d.ts' */
/** @import { Client } from '../types.d.ts' */

/**
 * A client that answers what an export reads from the services.
 *
 * @param {Services} services - The instance
 * @returns {Client} The client
 */
const clientOf = services =>
  /** @type {any} */ ({
    get: async (/** @type {string} */ path) => {
      if (path === '/settings') {
        return { sections: {} };
      }

      const key = /** @type {'projects' | 'people' | 'accounts'} */ (
        path.slice(1)
      );
      const rows = await services[key].list();

      return { [key]: rows };
    },
  });

it('exports the projects a person is limited to by name, without deleted ones', async () => {
  await using here = await createTestServices();
  await using elsewhere = await createTestServices();
  const { people, projects } = here.services;

  for (const name of ['api', 'web', 'gone']) {
    await projects.create({
      name,
      sourceKind: 'git',
      source: `https://example.com/${name}.git`,
    });
  }

  const api = await projects.get('api');
  await people.create({
    name: 'Zoe',
    permissions: { actions: ['ask'], projects: [api.id, 'web', 'gone'] },
  });
  const gone = await projects.get('gone');
  await projects.remove(gone.id);
  const document = await exportSeed(clientOf(here.services), {});
  const seed = parseSeedDocument(document);

  await applySeed({ services: elsewhere.services, seed });
  const zoe = await elsewhere.services.people.get('Zoe');
  assert.deepEqual(zoe.permissions?.projects, ['api', 'web']);
});
