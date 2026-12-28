export interface BrowserSecurityCase {
  name: string;
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  expectedStatus: 403 | 404;
}

/** Synthetic browser metadata cases for exercising same-origin mutation guards. */
export function createBrowserSecurityCases(): BrowserSecurityCase[] {
  return [
    {
      name: 'safe GET without browser metadata',
      method: 'GET',
      headers: {},
      expectedStatus: 404,
    },
    {
      name: 'cross-site mutation',
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
      expectedStatus: 403,
    },
    {
      name: 'mutation without origin metadata',
      method: 'POST',
      headers: {},
      expectedStatus: 403,
    },
    {
      name: 'same-origin browser mutation',
      method: 'POST',
      headers: { 'sec-fetch-site': 'same-origin' },
      expectedStatus: 404,
    },
    {
      name: 'foreign origin mutation',
      method: 'POST',
      headers: { origin: 'https://attacker.invalid' },
      expectedStatus: 403,
    },
  ];
}
