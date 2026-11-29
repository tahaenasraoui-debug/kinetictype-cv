import { describe, expect, it } from 'vitest';
import { SPLIT_PRESET_LAYOUTS, assignFingersByGeometry } from './customLayouts';
import { exportCustomLayoutJson, importKeyboardLayout } from './layoutImporters';

describe('layoutImporters & customLayouts', () => {
  it('parses KLE JSON with rotated thumb keys and filters VIA optional choices', () => {
    const kleJson = JSON.stringify([
      ['Q', 'W', { x: 2 }, 'O', 'P'],
      [{ y: 0.25 }, '0,0\n\n\n0,0', '0,1\n\n\n0,1', { r: 15, rx: 2, ry: 2 }, 'Space'],
    ]);

    const res = importKeyboardLayout(kleJson, { filename: 'custom_kle.json' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.detectedFormat).toBe('kle');
    expect(res.layout.keys).toHaveLength(6); // "0,1\n\n\n0,1" optional variant skipped
    const spaceKey = res.layout.keys.find((k) => k.code === 'Space');
    expect(spaceKey?.rotation).toBe(15);
    expect(res.layout.isSplit).toBe(true);
  });

  it('parses Vial .vil 8x6 Corne matrix with mod-taps and -1 placeholders', () => {
    const vil = JSON.stringify({
      version: 1,
      uid: 123,
      layout: [
        [
          ['KC_TAB', 'KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T'],
          ['KC_LCTL', 'LGUI_T(KC_A)', 'KC_S', 'KC_D', 'LCTL_T(KC_F)', 'KC_G'],
          ['KC_LSFT', 'KC_Z', 'KC_X', 'KC_C', 'KC_V', 'KC_B'],
          ['-1', '-1', '-1', 'KC_LGUI', 'MO(1)', 'MT(MOD_LSFT, KC_SPC)'],
          ['KC_BSPC', 'KC_P', 'KC_O', 'KC_I', 'KC_U', 'KC_Y'],
          ['KC_QUOT', 'KC_SCLN', 'KC_L', 'KC_K', 'KC_J', 'KC_H'],
          ['KC_ESC', 'KC_SLSH', 'KC_DOT', 'KC_COMM', 'KC_M', 'KC_N'],
          ['KC_ENT', 'LT(2, KC_SPC)', 'MO(1)', '-1', '-1', '-1'],
        ],
      ],
    });

    const res = importKeyboardLayout(vil, { filename: 'corne.vil' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.detectedFormat).toBe('vial');
    expect(res.layout.keys).toHaveLength(42);
    expect(res.layout.isSplit).toBe(true);
    expect(res.layout.keys.some((k) => k.code === 'KeyA' && k.label === 'A')).toBe(true);
    expect(res.layout.keys.some((k) => k.code === 'KeyF' && k.isHoming)).toBe(true);
    expect(res.layout.keys.some((k) => k.code === 'KeyJ')).toBe(true);
    expect(res.layout.keys.some((k) => k.code === 'Space')).toBe(true);
  });

  it('parses ZMK .keymap devicetree with comments and multi-token behaviors', () => {
    const corneZmk = `
/* Corne keymap */
/ {
  keymap {
    compatible = "zmk,keymap";
    default_layer {
      // Top row
      bindings = <
        &kp TAB   &kp Q &kp W &kp E &kp R &kp T   &kp Y &kp U &kp I     &kp O   &kp P    &kp BSPC
        &kp LCTRL &hml LGUI A &kp S &kp D &kp F &kp G &kp H &kp J &kp K &kp L   &kp SEMI &kp SQT
        &kp LSHFT &kp Z &kp X &kp C &kp V &kp B   &kp N &kp M &kp COMMA &kp DOT &kp FSLH &kp ESC
                        &kp LGUI &mo 1 &kp SPACE  &kp RET &lt 2 SPC &kp RALT
      >;
    };
  };
};`;

    const res = importKeyboardLayout(corneZmk, { filename: 'corne.keymap' });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.detectedFormat).toBe('zmk');
    expect(res.layout.name).toBe('corne');
    expect(res.layout.keys).toHaveLength(42);
    expect(res.layout.isSplit).toBe(true);
    expect(res.layout.keys.find((k) => k.code === 'KeyA')?.finger).toBe('L-Pinky');
    expect(res.layout.keys.find((k) => k.code === 'KeyF')?.isHoming).toBe(true);
    expect(res.layout.keys.find((k) => k.code === 'KeyJ')?.isHoming).toBe(true);
  });

  it('combines ZMK .keymap bindings with optional physical info.json positions', () => {
    const zmk = `bindings = < &kp Q &kp W &kp E &kp R >;`;
    const infoJson = JSON.stringify({
      name: 'Mini4',
      layouts: {
        default: {
          layout: [
            { x: 0, y: 0.2 },
            { x: 1, y: 0 },
            { x: 4, y: 0 },
            { x: 5, y: 0.2 },
          ],
        },
      },
    });

    const res = importKeyboardLayout(zmk, { secondaryInfoJson: infoJson });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.layout.keys).toHaveLength(4);
    expect(res.layout.isSplit).toBe(true);
    expect(res.layout.keys[0].label).toBe('Q');
    expect(res.layout.keys[2].x).toBe(4);
    expect(res.layout.keys[2].finger).toBe('R-Index');
  });

  it('round-trips exported KineticType layout JSON cleanly and rejects invalid input', () => {
    const corne = SPLIT_PRESET_LAYOUTS.SPLIT_CORNE_42;
    const exported = exportCustomLayoutJson(corne);
    const reimported = importKeyboardLayout(exported);
    expect(reimported.ok).toBe(true);
    if (reimported.ok) {
      expect(reimported.detectedFormat).toBe('kinetictype');
      expect(reimported.layout.keys).toHaveLength(42);
    }

    const assigned = assignFingersByGeometry(corne.keys, true);
    expect(assigned.find((k) => k.code === 'KeyJ')?.finger).toBe('R-Index');
    expect(importKeyboardLayout('   ').ok).toBe(false);
    expect(importKeyboardLayout('{ bad json').ok).toBe(false);
  });
});
