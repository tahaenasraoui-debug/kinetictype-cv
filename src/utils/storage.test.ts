// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MAX_SESSIONS_PER_USER } from './constants';
import {
  DEFAULT_QUAD,
  createDefaultProfile,
  deleteProfile,
  deleteProfileSession,
  loadPersistedState,
  renameProfile,
  resetProfileWeaknesses,
  savePersistedState,
  validateImportedState,
} from './storage';

describe('storage', () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('migrates legacy v2 top-level layout and calibration onto each user profile', () => {
    localStorage.setItem(
      'kinetictype_cv_state_v2',
      JSON.stringify({
        activeUserId: 'u1',
        layout: 'AZERTY_FR',
        calibration: DEFAULT_QUAD,
        fineTune: { offsetX: 0.01, offsetY: -0.01, parallaxFactor: 0.05 },
        customText: 'bonjour',
        users: [
          {
            id: 'u1',
            name: 'Legacy User',
            createdAt: 1000,
            cumulativeSeconds: 120,
            bestWpm: 75,
            sessions: [],
            weakChars: {},
            weakBigrams: {},
          },
        ],
      })
    );

    const loaded = loadPersistedState();
    expect(loaded.users).toHaveLength(1);
    expect(loaded.users[0].layout).toBe('AZERTY_FR');
    expect(loaded.users[0].fineTune.offsetX).toBe(0.01);
    expect(loaded.customText).toBe('bonjour');
  });

  it('validates imported JSON backups cleanly and rejects malformed payloads', () => {
    expect(validateImportedState(null).ok).toBe(false);
    expect(validateImportedState({ users: [] }).ok).toBe(false);
    expect(validateImportedState({ users: [{ id: '', name: '' }] }).ok).toBe(false);

    const valid = validateImportedState({
      activeUserId: 'missing',
      users: [createDefaultProfile('Alice')],
      customText: 'hello',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.state.activeUserId).toBe(valid.state.users[0].id);
    }
  });

  it('prunes sessions beyond MAX_SESSIONS_PER_USER and reports storage quota errors', () => {
    const profile = createDefaultProfile('Heavy User');
    profile.sessions = Array.from({ length: MAX_SESSIONS_PER_USER + 25 }, (_, i) => ({
      id: `run_${i}`,
      timestamp: 1000 + i,
      mode: '30s',
      layout: 'QWERTY_ANSI',
      durationSec: 30,
      hasVision: false,
      totalKeystrokes: 100,
      errorKeystrokes: 2,
      netWpm: 60,
      rawWpm: 62,
      accuracyPct: 98,
      formCompliancePct: null,
      shiftCompliancePct: null,
      rhythmConsistencyPct: 90,
      totalTravelKeys: 0,
      optimalTravelKeys: 0,
      efficiencyRatio: null,
      avgHomeRowDriftKeys: null,
      leftHandStrikes: 50,
      rightHandStrikes: 50,
      leftAvgLatencyMs: 120,
      rightAvgLatencyMs: 120,
      ergonomicScorePct: null,
      fatigueSpikeDetected: false,
      fingerBreakdown: {} as never,
      badHabits: [],
      weakChars: [],
      weakBigrams: [],
    }));

    const saveRes = savePersistedState({
      activeUserId: profile.id,
      users: [profile],
      customText: '',
      drillOptions: { includePunctuation: false, includeNumbers: false, autoIndentCode: true },
    });
    expect(saveRes.ok).toBe(true);

    const reloaded = loadPersistedState();
    expect(reloaded.users[0].sessions).toHaveLength(MAX_SESSIONS_PER_USER);
    expect(reloaded.users[0].sessions[0].id).toBe('run_25');

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const failedSave = savePersistedState(reloaded);
    expect(failedSave.ok).toBe(false);
    expect(failedSave.error).toContain('QuotaExceededError');
  });

  it('supports profile rename, safe delete, weakness reset, and session delete', () => {
    const u1 = createDefaultProfile('One');
    u1.weakChars = { z: 3 };
    u1.bestWpm = 88;
    u1.sessions = [
      {
        id: 's1',
        timestamp: 10,
        mode: '15s',
        layout: 'QWERTY_ANSI',
        durationSec: 15,
        hasVision: false,
        totalKeystrokes: 50,
        errorKeystrokes: 0,
        netWpm: 88,
        rawWpm: 88,
        accuracyPct: 100,
        formCompliancePct: null,
        shiftCompliancePct: null,
        rhythmConsistencyPct: 95,
        totalTravelKeys: 0,
        optimalTravelKeys: 0,
        efficiencyRatio: null,
        avgHomeRowDriftKeys: null,
        leftHandStrikes: 25,
        rightHandStrikes: 25,
        leftAvgLatencyMs: 100,
        rightAvgLatencyMs: 100,
        ergonomicScorePct: null,
        fatigueSpikeDetected: false,
        fingerBreakdown: {} as never,
        badHabits: [],
        weakChars: [],
        weakBigrams: [],
      },
    ];
    const u2 = createDefaultProfile('Two');

    let state = {
      activeUserId: u1.id,
      users: [u1, u2],
      customText: '',
      drillOptions: { includePunctuation: false, includeNumbers: false, autoIndentCode: true },
    };

    state = renameProfile(state, u1.id, 'Renamed One');
    expect(state.users[0].name).toBe('Renamed One');

    state = resetProfileWeaknesses(state, u1.id);
    expect(state.users[0].weakChars).toEqual({});

    state = deleteProfileSession(state, u1.id, 's1');
    expect(state.users[0].sessions).toHaveLength(0);
    expect(state.users[0].bestWpm).toBe(0);

    state = deleteProfile(state, u1.id);
    expect(state.users).toHaveLength(1);
    expect(state.activeUserId).toBe(u2.id);

    // Cannot delete the final remaining profile
    state = deleteProfile(state, u2.id);
    expect(state.users).toHaveLength(1);
  });

  it('strips prototype-pollution keys and non-finite entries when importing backups', () => {
    const payload = JSON.parse(
      '{"users":[{"id":"u1","name":"Safe","weakChars":{"__proto__":99,"constructor":5,"z":4,"bad":-2,"nan":null},"weakBigrams":{"prototype":10,"th":3}}]}'
    ) as unknown;

    const res = validateImportedState(payload);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const wc = res.state.users[0].weakChars;
    const wb = res.state.users[0].weakBigrams;
    expect(Object.prototype.hasOwnProperty.call(wc, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(wc, 'constructor')).toBe(false);
    expect(wc).toEqual({ z: 4 });
    expect(Object.prototype.hasOwnProperty.call(wb, 'prototype')).toBe(false);
    expect(wb).toEqual({ th: 3 });
  });
});
