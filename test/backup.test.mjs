import test from 'node:test';
import assert from 'node:assert/strict';
import { seal, unseal } from '../dist/backup.js';
import { demoOffer, restoreWorkspace } from '../dist/model.js';

test('encrypted offer backup restores and rejects tampering or wrong passphrase', async () => {
  const offer = demoOffer();
  const data = {version:1, selected:offer.id, offers:[offer]};
  const password = 'synthetic-test-only';
  const file = await seal(data, password);
  assert.deepEqual(restoreWorkspace(await unseal(file,password)), restoreWorkspace(data));
  await assert.rejects(unseal(file,'wrong password'));
  const bytes = new Uint8Array(await file.arrayBuffer());
  bytes[40] ^= 1;
  await assert.rejects(unseal(new Blob([bytes]),password));
  await assert.rejects(seal(data,'short'));
});
