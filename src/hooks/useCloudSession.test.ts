import { afterEach, describe, expect, it, vi } from 'vitest';
import { getApiBaseUrl, isCloudConfigured } from '../utils/apiClient';
import { nextPollDelayMs } from './useCloudSession';

describe('cloud configuration', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('is off in a production build with no API address', () => {
    vi.stubEnv('DEV', false);
    expect(isCloudConfigured()).toBe(false);
  });

  it('is on when an API address is set, including "/" for same-origin hosting', () => {
    vi.stubEnv('DEV', false);
    vi.stubEnv('VITE_API_BASE_URL', 'https://api.example.com/');
    expect(isCloudConfigured()).toBe(true);
    expect(getApiBaseUrl()).toBe('https://api.example.com');
    vi.stubEnv('VITE_API_BASE_URL', '/');
    expect(isCloudConfigured()).toBe(true);
    expect(getApiBaseUrl()).toBe('');
  });

  it('polls every 20s when healthy and backs off to at most 5 minutes', () => {
    expect([0, 1, 2, 3, 4, 50].map(nextPollDelayMs)).toEqual([
      20_000, 40_000, 80_000, 160_000, 300_000, 300_000,
    ]);
  });
});
