import { describe, expect, it } from 'vitest';
import {
  idleTarget,
  idleWatchEnabled,
  IDLE_LEVELS,
  IDLE_TARGET_MS,
  IDLE_TOAST_MS,
  IMPASSE_EMPTY_MS,
  IMPASSE_FAILS,
  MODAL_OCCURRENCES,
  wantsImpasseVisit,
  wantsStuckModal,
} from '../src/game/filet';

describe('veille d’inactivité (§ 5)', () => {
  it('signale l’élève passif avant 25 s (critère de la spec)', () => {
    expect(IDLE_TARGET_MS).toBeLessThan(25_000);
    expect(IDLE_TOAST_MS).toBeGreaterThan(IDLE_TARGET_MS);
  });

  it('ne veille que les 10 premiers rangs', () => {
    expect(idleWatchEnabled(0)).toBe(true);
    expect(idleWatchEnabled(IDLE_LEVELS - 1)).toBe(true);
    expect(idleWatchEnabled(IDLE_LEVELS)).toBe(false);
    expect(idleWatchEnabled(500)).toBe(false);
  });

  it('vise la réserve quand le plan est vide, le plan sinon', () => {
    expect(idleTarget(true)).toBe('palette');
    expect(idleTarget(false)).toBe('board');
  });
});

describe('modale « bloqué » (§ 5)', () => {
  it('tombe à la 3ᵉ occurrence, pas avant', () => {
    expect(wantsStuckModal({ count: MODAL_OCCURRENCES - 1, modalSeen: false, off: false })).toBe(
      false,
    );
    expect(wantsStuckModal({ count: MODAL_OCCURRENCES, modalSeen: false, off: false })).toBe(true);
    expect(wantsStuckModal({ count: MODAL_OCCURRENCES + 5, modalSeen: false, off: false })).toBe(
      true,
    );
  });

  it('au plus une fois par niveau, jamais si « Ne plus proposer » est coché', () => {
    expect(wantsStuckModal({ count: 9, modalSeen: true, off: false })).toBe(false);
    expect(wantsStuckModal({ count: 9, modalSeen: false, off: true })).toBe(false);
  });
});

describe('visite guidée de l’impasse (§ 5)', () => {
  it('4 échecs de suite suffisent', () => {
    expect(wantsImpasseVisit({ fails: IMPASSE_FAILS - 1, emptyMs: 0, seen: false })).toBe(false);
    expect(wantsImpasseVisit({ fails: IMPASSE_FAILS, emptyMs: 0, seen: false })).toBe(true);
  });

  it('2 minutes de plan vide suffisent aussi', () => {
    expect(wantsImpasseVisit({ fails: 0, emptyMs: IMPASSE_EMPTY_MS - 1, seen: false })).toBe(false);
    expect(wantsImpasseVisit({ fails: 0, emptyMs: IMPASSE_EMPTY_MS, seen: false })).toBe(true);
  });

  it('une seule proposition par niveau', () => {
    expect(wantsImpasseVisit({ fails: 99, emptyMs: 99 * IMPASSE_EMPTY_MS, seen: true })).toBe(
      false,
    );
  });
});
