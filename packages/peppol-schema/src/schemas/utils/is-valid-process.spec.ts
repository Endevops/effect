import { describe, expect, it } from 'vite-plus/test';

import { processesList } from '#/values/processes.generated.ts';

import { isValidProcess } from './is-valid-process.ts';

describe('isValidProcess', () => {
  it.each(processesList)('returns true for a valid process id (%s)', processId => {
    expect(isValidProcess(processId)).toBe(true);
  });

  it('returns false for an unknown process id', () => {
    expect(isValidProcess('cenbii-procid-ubl::urn:not:a:process')).toBe(false);
  });
});
