import { describe, expect, it } from 'vitest';
import { SPLIT_PRESET_LAYOUTS, assignFingersByGeometry } from './customLayouts';
import {
  IMPORT_SAMPLES,
  exportCustomLayoutJson,
  importKeyboardLayout,
  normalizeImportUrl,
} from './layoutImporters';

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

  it('supports multi-layer VIA backup JSON with ANY() wrappers', () => {
    const layer0 = [
      'KC_TAB',
      'KC_Q',
      'KC_W',
      'KC_E',
      'KC_R',
      'KC_T',
      'KC_Y',
      'KC_U',
      'KC_I',
      'KC_O',
      'KC_P',
      'KC_BSPC',
      'KC_LCTL',
      'ANY(LCTL_T(KC_A))',
      'KC_S',
      'KC_D',
      'KC_F',
      'KC_G',
      'KC_H',
      'KC_J',
      'KC_K',
      'KC_L',
      'KC_SCLN',
      'KC_QUOT',
      'KC_LSFT',
      'KC_Z',
      'KC_X',
      'KC_C',
      'KC_V',
      'KC_B',
      'KC_N',
      'KC_M',
      'KC_COMM',
      'KC_DOT',
      'KC_SLSH',
      'KC_ESC',
      'KC_LGUI',
      'MO(1)',
      'KC_SPC',
      'KC_ENT',
      'MO(1)',
      'KC_RALT',
    ];
    const layer1 = Array.from({ length: 42 }, (_, i) => (i === 1 ? 'KC_1' : 'KC_TRNS'));
    const viaJson = JSON.stringify({ name: 'Via Multi', layers: [layer0, layer1] });

    const res0 = importKeyboardLayout(viaJson, { layerIndex: 0 });
    expect(res0.ok).toBe(true);
    if (!res0.ok) return;
    expect(res0.layerCount).toBe(2);
    expect(res0.selectedLayerIndex).toBe(0);
    expect(res0.layout.keys).toHaveLength(42);
    expect(res0.layout.keys.some((k) => k.code === 'KeyA' && k.label === 'A')).toBe(true);

    const res1 = importKeyboardLayout(viaJson, { layerIndex: 1 });
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;
    expect(res1.selectedLayerIndex).toBe(1);
    expect(res1.layout.keys[1]?.code).toBe('Digit1');
  });

  it('resolves Vial .vil LTn() wrappers, multi-layer index, and embedded KLE matrix coords', () => {
    const vil = JSON.stringify({
      name: 'Vial KLE Matrix',
      version: 1,
      layouts: {
        keymap: [
          ['0,0', '0,1', { x: 2 }, '0,2', '0,3'],
          ['1,0', '1,1', { x: 2 }, '1,2', '1,3'],
        ],
      },
      layout: [
        [
          ['KC_Q', 'KC_W', 'KC_P', 'KC_O'],
          ['KC_A', 'KC_S', 'LT1(KC_SPC)', 'KC_ENT'],
        ],
        [
          ['KC_1', 'KC_2', 'KC_0', 'KC_9'],
          ['KC_LCTL', 'KC_LSFT', 'KC_SPC', 'KC_DEL'],
        ],
      ],
    });

    const res0 = importKeyboardLayout(vil, { layerIndex: 0 });
    expect(res0.ok).toBe(true);
    if (!res0.ok) return;
    expect(res0.detectedFormat).toBe('vial');
    expect(res0.layerCount).toBe(2);
    expect(res0.layout.keys.find((k) => k.label === 'Q')).toBeDefined();
    expect(res0.layout.keys.find((k) => k.code === 'Space')).toBeDefined();
    expect(res0.layout.keys.find((k) => k.label === '0,0')).toBeUndefined();

    const res1 = importKeyboardLayout(vil, { layerIndex: 1 });
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;
    expect(res1.selectedLayerIndex).toBe(1);
    expect(res1.layout.keys.find((k) => k.code === 'Digit1')).toBeDefined();
    expect(res1.layout.keys.find((k) => k.code === 'Delete')).toBeDefined();
  });

  it('ignores ZMK behaviors/combos blocks above keymap and parses display-name layers + LS(N1) + custom hold-tap', () => {
    const complexZmk = `
/ {
  behaviors {
    hm: custom_homerow {
      compatible = "zmk,behavior-hold-tap";
      #binding-cells = <2>;
      bindings = <&kp>, <&kp>;
    };
  };

  combos {
    compatible = "zmk,combos";
    combo_esc {
      key-positions = <0 1>;
      bindings = <&kp ESC>;
    };
  };

  keymap {
    compatible = "zmk,keymap";

    default_layer {
      display-name = "Base";
      bindings = <
        &kp TAB   &kp Q &kp W &kp E &kp R &kp T   &kp Y &kp U &kp I     &kp O   &kp P    &kp BSPC
        &kp LCTRL &hm LGUI A &kp S &kp D &kp F &kp G   &kp H &kp J &kp K &kp L   &kp SEMI &kp SQT
        &kp LSHFT &kp Z &kp X &kp C &kp V &kp B   &kp N &kp M &kp COMMA &kp DOT &kp FSLH &kp ESC
                        &kp LGUI &mo 1 &kp SPACE  &kp RET &lt 1 SPC &sk LALT
      >;
    };

    lower_layer {
      display-name = "Lower";
      bindings = <
        &kp GRAVE &kp LS( N1 ) &kp AT &kp HASH &kp DLLR &kp PRCNT &kp CARET &kp AMPS &kp ASTRK &kp LPAR &kp RPAR &kp BSPC
        &trans &trans &trans &trans &trans &trans &kp LEFT &kp DOWN &kp UP &kp RIGHT &trans &trans
        &trans &trans &trans &trans &trans &trans &trans &trans &trans &trans &trans &key_repeat
                        &trans &trans &kp SPACE  &kp RET &trans &bootloader
      >;
    };
  };
};`;

    const res0 = importKeyboardLayout(complexZmk, { filename: 'my_corne.keymap', layerIndex: 0 });
    expect(res0.ok).toBe(true);
    if (!res0.ok) return;
    expect(res0.detectedFormat).toBe('zmk');
    expect(res0.layerCount).toBe(2);
    expect(res0.layerNames).toEqual(['Base', 'Lower']);
    expect(res0.layout.keys).toHaveLength(42);
    expect(res0.layout.keys.find((k) => k.code === 'KeyA')).toBeDefined();

    const res1 = importKeyboardLayout(complexZmk, { filename: 'my_corne.keymap', layerIndex: 1 });
    expect(res1.ok).toBe(true);
    if (!res1.ok) return;
    expect(res1.selectedLayerIndex).toBe(1);
    expect(res1.layout.keys.find((k) => k.label === '!')).toBeDefined();
    expect(res1.layout.keys.find((k) => k.label === 'Rep')).toBeDefined();
    expect(res1.layout.keys.find((k) => k.label === 'Boot')).toBeDefined();
  });

  it('supports 36-key Corne/Sweep split and 61-key ANSI VIA imports, URL normalization, and built-in samples', () => {
    const keys36 = [
      'KC_Q',
      'KC_W',
      'KC_E',
      'KC_R',
      'KC_T',
      'KC_Y',
      'KC_U',
      'KC_I',
      'KC_O',
      'KC_P',
      'KC_A',
      'KC_S',
      'KC_D',
      'KC_F',
      'KC_G',
      'KC_H',
      'KC_J',
      'KC_K',
      'KC_L',
      'KC_SCLN',
      'KC_Z',
      'KC_X',
      'KC_C',
      'KC_V',
      'KC_B',
      'KC_N',
      'KC_M',
      'KC_COMM',
      'KC_DOT',
      'KC_SLSH',
      'KC_LGUI',
      'MO(1)',
      'KC_SPC',
      'KC_ENT',
      'MO(2)',
      'KC_RALT',
    ];
    const res36 = importKeyboardLayout(JSON.stringify({ name: 'Corne36', layers: [keys36] }));
    expect(res36.ok).toBe(true);
    if (res36.ok) {
      expect(res36.layout.keys).toHaveLength(36);
      expect(res36.layout.isSplit).toBe(true);
    }

    const keys61 = Array.from({ length: 61 }, (_, i) => (i === 57 ? 'KC_SPC' : 'KC_A'));
    const res61 = importKeyboardLayout(JSON.stringify({ name: 'ANSI61', layers: [keys61] }));
    expect(res61.ok).toBe(true);
    if (res61.ok) {
      expect(res61.layout.keys).toHaveLength(61);
      expect(res61.layout.isSplit).toBe(false);
    }

    expect(normalizeImportUrl('https://github.com/foostan/crkbd/blob/main/corne.keymap')).toBe(
      'https://raw.githubusercontent.com/foostan/crkbd/main/corne.keymap'
    );
    expect(normalizeImportUrl('https://example.com/keymap.vil')).toBe(
      'https://example.com/keymap.vil'
    );
    expect(normalizeImportUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeImportUrl('not a url')).toBeNull();
    expect(normalizeImportUrl('http://example.com/keymap.vil')).toBeNull();
    expect(normalizeImportUrl('https://localhost/keymap.vil')).toBeNull();
    expect(normalizeImportUrl('https://127.0.0.1/keymap.vil')).toBeNull();
    expect(normalizeImportUrl('https://192.168.1.50/keymap.vil')).toBeNull();
    expect(normalizeImportUrl('https://10.0.0.1/keymap.vil')).toBeNull();
    expect(normalizeImportUrl('https://[::1]/keymap.vil')).toBeNull();

    for (const key of ['via', 'vial', 'zmk'] as const) {
      const sampleRes = importKeyboardLayout(IMPORT_SAMPLES[key].content, {
        filename: IMPORT_SAMPLES[key].filename,
      });
      expect(sampleRes.ok).toBe(true);
      if (sampleRes.ok) {
        expect(sampleRes.layerCount).toBe(2);
        expect(sampleRes.layout.keys).toHaveLength(42);
      }
    }
  });
});
