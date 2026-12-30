// @vitest-environment jsdom
import {afterEach, describe, expect, it, vi} from 'vitest';
import {findSaver} from '../src/web/save-file';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('findSaver', () => {
  it('uses the platform downloads capability inside Claude', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('claude', {use: vi.fn().mockResolvedValue({save})});
    const saver = await findSaver();
    const data = new Blob(['a']);
    await saver?.('plan.csv', data);
    expect(save).toHaveBeenCalledWith({filename: 'plan.csv', data});
  });

  it('gives no saver when Claude does not allow downloads', async () => {
    vi.stubGlobal('claude', {use: vi.fn().mockRejectedValue(new Error('no'))});
    expect(await findSaver()).toBeNull();
  });

  it('downloads through a link anywhere else', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const saver = await findSaver();
    await saver?.('plan.csv', new Blob(['a']));
    expect(click).toHaveBeenCalled();
  });
});
