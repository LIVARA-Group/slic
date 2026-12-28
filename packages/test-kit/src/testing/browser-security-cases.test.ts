import { describe, expect, it } from 'vitest';
import { createBrowserSecurityCases } from './browser-security-cases.js';

describe('browser security test cases', () => {
  it('provides a stable set of safe and hostile request metadata', () => {
    const first = createBrowserSecurityCases();
    const second = createBrowserSecurityCases();

    expect(first).toEqual(second);
    expect(first.filter((testCase) => testCase.expectedStatus === 403)).toHaveLength(3);
    expect(first.filter((testCase) => testCase.expectedStatus === 404)).toHaveLength(2);
  });
});
