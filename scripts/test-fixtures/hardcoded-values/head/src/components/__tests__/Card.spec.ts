import { expect, it } from 'vitest';
it('主色', () => { expect(getComputedStyle(document.body).color).toBe('#ffffff'); });
