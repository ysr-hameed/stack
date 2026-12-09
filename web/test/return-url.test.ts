import { describe, expect, it } from 'vitest';
import { safeReturnUrl } from '../src/lib/return-url';
describe('checkout return links', () => {
  it.each(['javascript:alert(1)', 'data:text/html,hello', '//evil.example', 'https://trusted.example@evil.example', 'http://public.example', '/relative', 'not a URL', null])('rejects unsafe target %s', value => {
    expect(safeReturnUrl(value)).toBeNull();
  });
  it.each(['https://app.example/billing?status=paid', 'http://localhost:3000/billing'])('allows an explicit safe target %s', value => {
    expect(safeReturnUrl(value)).toBe(value);
  });
});
