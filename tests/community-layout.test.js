import { describe, expect, test } from 'vitest';
import { readFile } from 'node:fs/promises';

describe('community responsive regressions', () => {
  test('forum threads and announcement dialogs have dedicated layouts', async () => {
    const css = await readFile('src/components/Community/community.css', 'utf8');
    expect(css).toContain('.post-thread');
    expect(css).toContain('.thread-reply');
    expect(css).toContain('.community-modal-backdrop');
  });
});
