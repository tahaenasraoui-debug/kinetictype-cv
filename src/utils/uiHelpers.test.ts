import { describe, expect, it, vi } from 'vitest';
import { computeKeyboardSvgHeight, drawOrientedVideoFrame, formatHours } from './uiHelpers';

describe('uiHelpers', () => {
  it('formats elapsed seconds in fixed 2-decimal hours', () => {
    expect(formatHours(0)).toBe('0.00 h');
    expect(formatHours(1800)).toBe('0.50 h');
    expect(formatHours(5400)).toBe('1.50 h');
  });

  it('clamps virtual keyboard SVG height safely across extreme aspect ratios', () => {
    expect(computeKeyboardSvgHeight({ cols: 15, rows: 5 })).toBe(300);
    expect(computeKeyboardSvgHeight({ cols: 15, rows: 2 })).toBe(210);
    expect(computeKeyboardSvgHeight({ cols: 6, rows: 8 })).toBe(440);
    expect(computeKeyboardSvgHeight({ cols: 0, rows: 5 }, 720, 160, 340)).toBe(340);
  });

  it('applies flip180 and mirrorX transforms before drawing video frame', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      translate: vi.fn(),
      scale: vi.fn(),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    const video = {} as HTMLVideoElement;

    drawOrientedVideoFrame(ctx, video, 320, 180, { flip180: true, mirrorX: true });
    expect(ctx.save).toHaveBeenCalledTimes(1);
    expect(ctx.translate).toHaveBeenNthCalledWith(1, 320, 180);
    expect(ctx.scale).toHaveBeenNthCalledWith(1, -1, -1);
    expect(ctx.translate).toHaveBeenNthCalledWith(2, 320, 0);
    expect(ctx.scale).toHaveBeenNthCalledWith(2, -1, 1);
    expect(ctx.drawImage).toHaveBeenCalledWith(video, 0, 0, 320, 180);
    expect(ctx.restore).toHaveBeenCalledTimes(1);
  });
});
