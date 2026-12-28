/* How a comment shows the people it mentions: by the rule that decides who is notified
   (src/core/mentions.js; notify.test.js checks the server's side). */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import './dom-stub.js';

vi.mock('virtual:icons', () => ({ ICONS: {} }));
import { S } from '../../src/core/store.js';
import { fmtComment } from '../../src/ui/helpers.js';

const at = name => `<span class="mention">@${name}</span>`;
beforeEach(() => {
  S.data.members = ['Sam Lee', 'Sam', 'Ada <O’Neil> & co'].map((name, i) => ({ id: 'm' + i, name }));
  S.data.teams = [{ id: 'web', name: 'Sam Fans' }];
});

describe('mentions in a comment', () => {
  it('marks the longest name once, not a shorter one inside it', () => {
    expect(fmtComment('Hi @Sam Lee, @Sam.')).toBe(`Hi ${at('Sam Lee')}, ${at('Sam')}.`);
    // A team's name isn't the person it starts with.
    expect(fmtComment('Hi @Sam Fans')).toBe('Hi @Sam Fans');
  });
  it('escapes the names and everything around them', () => {
    expect(fmtComment('<b> @Ada <O’Neil> & co <i>')).toBe(`&lt;b&gt; ${at('Ada &lt;O’Neil&gt; &amp; co')} &lt;i&gt;`);
  });
});
