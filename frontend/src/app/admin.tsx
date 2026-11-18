import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TextInput, SafeAreaView,
  Alert, Modal, Linking, Platform, useWindowDimensions, ActivityIndicator, RefreshControl, Animated, Easing, GestureResponderEvent, StyleProp, ViewStyle, Image, Pressable
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, Camera } from 'expo-camera';
import Constants from 'expo-constants';


/* ================= مكوّنات مدمجة: QR + الحركات + بطاقة العضو ================= */

/* ============================================================================
 * مولّد QR بدون أي مكتبة خارجية (بايت مود، مستوى تصحيح M، إصدارات 1-10)
 * يُرسم بمكوّنات View فقط فيعمل على الهاتف والآيباد والويب.
 * ========================================================================== */

const ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const NUM_BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const MAX_VERSION = 10;

function utf8Bytes(text: string): number[] {
  const enc = unescape(encodeURIComponent(text));
  const out: number[] = [];
  for (let i = 0; i < enc.length; i++) out.push(enc.charCodeAt(i));
  return out;
}

function rawModules(ver: number): number {
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) {
    const n = Math.floor(ver / 7) + 2;
    r -= (25 * n - 10) * n - 55;
    if (ver >= 7) r -= 36;
  }
  return r;
}

const dataCodewords = (ver: number) =>
  Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[ver] * NUM_BLOCKS[ver];

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsDivisor(degree: number): number[] {
  const result: number[] = new Array(degree).fill(0);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function rsRemainder(data: number[], divisor: number[]): number[] {
  const result: number[] = new Array(divisor.length).fill(0);
  for (const b of data) {
    const factor = b ^ (result.shift() as number);
    result.push(0);
    divisor.forEach((c, i) => { result[i] ^= gfMul(c, factor); });
  }
  return result;
}

const bit = (x: number, i: number) => ((x >>> i) & 1) !== 0;

function makeQrMatrix(text: string): boolean[][] {
  const bytes = utf8Bytes(text);

  // اختيار أصغر إصدار يتسع للبيانات
  let ver = 1;
  for (; ver <= MAX_VERSION; ver++) {
    const cc = ver < 10 ? 8 : 16;
    if (4 + cc + bytes.length * 8 <= dataCodewords(ver) * 8) break;
  }
  if (ver > MAX_VERSION) throw new Error('QR data too long');

  // تجميع البتات
  const bits: number[] = [];
  const push = (val: number, len: number) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  push(0x4, 4);
  push(bytes.length, ver < 10 ? 8 : 16);
  bytes.forEach((b) => push(b, 8));
  const capBits = dataCodewords(ver) * 8;
  push(0, Math.min(4, capBits - bits.length));
  push(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < capBits; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }

  // ECC + interleave
  const nb = NUM_BLOCKS[ver];
  const eccLen = ECC_PER_BLOCK[ver];
  const rawCw = Math.floor(rawModules(ver) / 8);
  const shortBlocks = nb - (rawCw % nb);
  const shortLen = Math.floor(rawCw / nb);
  const div = rsDivisor(eccLen);
  const blocks: number[][] = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < shortBlocks ? 0 : 1));
    k += dat.length;
    const ecc = rsRemainder(dat, div);
    if (i < shortBlocks) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const codewords: number[] = [];
  for (let i = 0; i < blocks[0].length; i++) {
    blocks.forEach((blk, j) => {
      if (i !== shortLen - eccLen || j >= shortBlocks) codewords.push(blk[i]);
    });
  }

  // رسم الأنماط الثابتة
  const size = ver * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const isFn: boolean[][] = Array.from({ length: size }, () => new Array(size).fill(false));
  const setFn = (x: number, y: number, dark: boolean) => { modules[y][x] = dark; isFn[y][x] = true; };

  for (let i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
  const finder = (cx: number, cy: number) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const dist = Math.max(Math.abs(dx), Math.abs(dy));
      const xx = cx + dx, yy = cy + dy;
      if (xx >= 0 && xx < size && yy >= 0 && yy < size) setFn(xx, yy, dist !== 2 && dist !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);

  if (ver > 1) {
    const n = Math.floor(ver / 7) + 2;
    const step = ver === 32 ? 26 : Math.ceil((ver * 4 + 4) / (n * 2 - 2)) * 2;
    const pos = [6];
    for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
        setFn(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }

  const drawFormat = (mask: number) => {
    const d = (0 << 3) | mask; // مستوى M = 0
    let rem = d;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits15 = ((d << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setFn(8, i, bit(bits15, i));
    setFn(8, 7, bit(bits15, 6)); setFn(8, 8, bit(bits15, 7)); setFn(7, 8, bit(bits15, 8));
    for (let i = 9; i < 15; i++) setFn(14 - i, 8, bit(bits15, i));
    for (let i = 0; i < 8; i++) setFn(size - 1 - i, 8, bit(bits15, i));
    for (let i = 8; i < 15; i++) setFn(8, size - 15 + i, bit(bits15, i));
    setFn(8, size - 8, true);
  };
  drawFormat(0);

  if (ver >= 7) {
    let rem = ver;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vb = (ver << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3), b = Math.floor(i / 3);
      setFn(a, b, bit(vb, i)); setFn(b, a, bit(vb, i));
    }
  }

  // وضع البيانات بنمط الزجزاج
  let idx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!isFn[y][x] && idx < codewords.length * 8) {
          modules[y][x] = bit(codewords[idx >>> 3], 7 - (idx & 7));
          idx++;
        }
      }
    }
  }

  const applyMask = (mask: number) => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let inv: boolean;
      switch (mask) {
        case 0: inv = (x + y) % 2 === 0; break;
        case 1: inv = y % 2 === 0; break;
        case 2: inv = x % 3 === 0; break;
        case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: inv = ((x * y) % 2) + ((x * y) % 3) === 0; break;
        case 6: inv = (((x * y) % 2) + ((x * y) % 3)) % 2 === 0; break;
        default: inv = (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
      }
      if (inv && !isFn[y][x]) modules[y][x] = !modules[y][x];
    }
  };

  // اختيار أفضل قناع (قاعدتا الأشرطة المتتالية والكتل 2×2)
  const penalty = () => {
    let p = 0;
    for (let a = 0; a < size; a++) {
      for (const horiz of [true, false]) {
        let run = 1;
        for (let b = 1; b < size; b++) {
          const cur = horiz ? modules[a][b] : modules[b][a];
          const prev = horiz ? modules[a][b - 1] : modules[b - 1][a];
          if (cur === prev) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
        }
      }
    }
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) {
      const c = modules[y][x];
      if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) p += 3;
    }
    return p;
  };
  let best = 0, bestP = Infinity;
  for (let m = 0; m < 8; m++) {
    applyMask(m); drawFormat(m);
    const p = penalty();
    if (p < bestP) { bestP = p; best = m; }
    applyMask(m);
  }
  applyMask(best); drawFormat(best);
  return modules;
}

type QRProps = { value: string; size?: number; color?: string; background?: string; quiet?: number };

/** يرسم الـ QR بمكوّنات View (صفوف مدمجة لتقليل عدد العناصر). */
function QRCode({ value, size = 200, color = '#B8893A', background = '#FFFEFA', quiet = 2 }: QRProps) {
  const matrix = useMemo(() => {
    try { return makeQrMatrix(value || ' '); } catch (e) { return null; }
  }, [value]);

  if (!matrix) return <View style={{ width: size, height: size, backgroundColor: background }} />;

  const n = matrix.length;
  const total = n + quiet * 2;
  const cell = Math.max(1, Math.floor(size / total));
  const px = cell * total;

  const runs: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      if (matrix[y][x]) {
        let w = 1;
        while (x + w < n && matrix[y][x + w]) w++;
        runs.push({ x, y, w });
        x += w;
      } else x++;
    }
  }

  return (
    <View style={{ width: px, height: px, backgroundColor: background }} accessibilityLabel="QR code">
      {runs.map((r, i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: (r.x + quiet) * cell, top: (r.y + quiet) * cell, width: r.w * cell, height: cell, backgroundColor: color }}
        />
      ))}
    </View>
  );
}


const ND = Platform.OS !== 'web';

const pressFx = (s: any) => ({
  transform: [{ scale: s.pressed ? 0.95 : s.hovered ? 1.02 : 1 }],
  opacity: s.pressed ? 0.85 : 1,
  ...(Platform.OS === 'web' ? ({ transitionProperty: 'transform, opacity, background-color', transitionDuration: '160ms', cursor: 'pointer' } as any) : {}),
});
/** بديل TouchableOpacity بحركة ضغط وتحويم ناعمة */
const TouchableOpacity = ({ style, children, activeOpacity, ...rest }: any) => (
  <Pressable {...rest} style={(s: any) => [typeof style === 'function' ? style(s) : style, pressFx(s)]}>{children}</Pressable>
);
const CloseX = ({ onPress, rtl = true, top = 10 }: { onPress: () => void; rtl?: boolean; top?: number }) => (
  <Pressable onPress={onPress} hitSlop={10} accessibilityLabel="إغلاق"
    style={(s: any) => [cxs.btn, { top }, rtl ? { left: 10 } : { right: 10 }, s.pressed && { transform: [{ scale: 0.88 }], opacity: 0.8 }, s.hovered && { backgroundColor: '#F5EBD6' }]}>
    <Text style={cxs.txt}>✕</Text>
  </Pressable>
);
const cxs = StyleSheet.create({
  btn: { position: 'absolute', zIndex: 50, width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFEFA', borderWidth: 1, borderColor: '#E6D8B8', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, elevation: 4 },
  txt: { fontSize: 16, fontWeight: '900', color: '#9A6B2F' },
});

/** نسخة ثابتة بلا حركة دخول (للمكوّنات المعرّفة داخل الشاشة حتى لا تومض عند كل تحديث) */
function Still({ children, style, delay, distance }: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle> | undefined;
  delay?: number;
  distance?: number;
}): React.JSX.Element {
  return <View style={style}>{children}</View>;
}

/** ظهور تدريجي مع صعود خفيف (للبطاقات والقوائم) */
function FadeUp({ children, delay = 0, style, distance = 16 }: { children: React.ReactNode; delay?: number; style?: StyleProp<ViewStyle>; distance?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 520, delay, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** ظهور النوافذ المنبثقة: تكبير ناعم */
function PopIn({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, friction: 7, tension: 70, useNativeDriver: ND }).start();
  }, []);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

const SPARK = ['#C9A961', '#E8DAB4', '#B8893A', '#D9BE7C', '#FFFEFA', '#B89B52'];

/**
 * زر بحركة: ينكمش عند اللمس، وتنتشر موجة (ripple) من نقطة اللمس،
 * ومع sparkle تتطاير شرارات ذهبية صغيرة.
 */
function PressFx({
  children, onPress, style, rippleColor = 'rgba(184,137,58,0.35)', sparkle = false, disabled = false, scaleTo = 0.95, shine = false,
}: {
  children: React.ReactNode; onPress?: (e: GestureResponderEvent) => void; style?: StyleProp<ViewStyle>;
  rippleColor?: string; sparkle?: boolean; disabled?: boolean; scaleTo?: number; shine?: boolean;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const ripple = useRef(new Animated.Value(0)).current;
  const spark = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const [origin, setOrigin] = useState({ x: 0, y: 0 });
  const [boxW, setBoxW] = useState(120);

  const pressIn = (e: GestureResponderEvent) => {
    setOrigin({ x: e.nativeEvent.locationX ?? 0, y: e.nativeEvent.locationY ?? 0 });
    Animated.spring(scale, { toValue: scaleTo, friction: 6, tension: 220, useNativeDriver: ND }).start();
  };
  const pressOut = () => Animated.spring(scale, { toValue: 1, friction: 4, tension: 120, useNativeDriver: ND }).start();

  const fire = (e: GestureResponderEvent) => {
    ripple.setValue(0);
    Animated.timing(ripple, { toValue: 1, duration: 520, easing: Easing.out(Easing.quad), useNativeDriver: ND }).start();
    if (shine) {
      sweep.setValue(0);
      Animated.timing(sweep, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
    }
    if (sparkle) {
      spark.setValue(0);
      Animated.timing(spark, { toValue: 1, duration: 650, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
    }
    onPress && onPress(e);
  };

  const R = 140;
  const flat = StyleSheetFlat(style);
  const outer: any = {}; const inner: any = {};
  Object.keys(flat).forEach((k) => { (LAYOUT_KEYS.includes(k) ? outer : inner)[k] = flat[k]; });
  const shineStyle: any = shine ? {
    borderWidth: 1, borderColor: 'rgba(235,246,243,0.65)',
    shadowColor: '#765A28', shadowOpacity: 0.32, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4,
  } : null;
  return (
    <Pressable onPress={fire} onPressIn={pressIn} onPressOut={pressOut} disabled={disabled} style={outer}>
      <Animated.View
        onLayout={(e) => setBoxW(e.nativeEvent.layout.width)}
        style={[inner, shineStyle, { transform: [{ scale }], overflow: (sparkle || shine) ? 'visible' : 'hidden', opacity: disabled ? 0.5 : 1 }]}>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0, overflow: 'hidden', borderRadius: (inner.borderRadius as number) || 0 }}>
          {shine ? (
            <>
              <View style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '52%', backgroundColor: 'rgba(255,255,255,0.20)' }} />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '30%', backgroundColor: 'rgba(10,50,48,0.10)' }} />
              <Animated.View
                style={{
                  position: 'absolute', top: -20, bottom: -20, width: Math.max(28, boxW * 0.28), backgroundColor: 'rgba(255,255,255,0.45)',
                  opacity: sweep.interpolate({ inputRange: [0, 0.1, 0.9, 1], outputRange: [0, 1, 1, 0] }),
                  transform: [
                    { translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-boxW * 0.4, boxW * 1.2] }) },
                    { rotate: '20deg' },
                  ],
                }}
              />
            </>
          ) : null}
          <Animated.View
            style={{
              position: 'absolute', left: origin.x - R / 2, top: origin.y - R / 2, width: R, height: R, borderRadius: R / 2,
              backgroundColor: rippleColor,
              opacity: ripple.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.9, 0] }),
              transform: [{ scale: ripple.interpolate({ inputRange: [0, 1], outputRange: [0.1, 3.2] }) }],
            }}
          />
        </View>
        {children}
        {sparkle && (
          <View pointerEvents="none" style={{ position: 'absolute', left: origin.x, top: origin.y }}>
            {SPARK.map((c, i) => {
              const ang = (Math.PI * 2 * i) / SPARK.length;
              return (
                <Animated.View
                  key={i}
                  style={{
                    position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: c,
                    opacity: spark.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 1, 0] }),
                    transform: [
                      { translateX: spark.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(ang) * 46] }) },
                      { translateY: spark.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(ang) * 46 - 8] }) },
                      { scale: spark.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1.2, 0.3] }) },
                    ],
                  }}
                />
              );
            })}
          </View>
        )}
      </Animated.View>
    </Pressable>
  );
}

// خصائص التموضع تُطبَّق على غلاف الضغط ليعمل flex والعرض والهوامش بشكل صحيح
const LAYOUT_KEYS = ['flex', 'flexGrow', 'flexShrink', 'flexBasis', 'width', 'minWidth', 'maxWidth', 'height', 'alignSelf',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical', 'position', 'top', 'bottom', 'left', 'right'];

// يدمج نمط الزر (قد يكون مصفوفة) لقراءة borderRadius
function StyleSheetFlat(s: any): any {
  if (!s) return {};
  if (Array.isArray(s)) return s.reduce((acc, x) => ({ ...acc, ...StyleSheetFlat(x) }), {});
  return s;
}

/** دوائر ذهبية عائمة بخلفية الشاشة (حركة بطيئة هادئة) */
function FloatingOrbs() {
  const a = useRef(new Animated.Value(0)).current;
  const b = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = (v: Animated.Value, d: number) =>
      Animated.loop(Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(v, { toValue: 0, duration: d, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ])).start();
    loop(a, 7000); loop(b, 9000);
  }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' }}>
      <Animated.View style={{ position: 'absolute', top: -90, right: -70, width: 320, height: 320, borderRadius: 160, backgroundColor: 'rgba(61,122,118,0.14)',
        transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, 40] }) }, { translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, -25] }) }] }} />
      <Animated.View style={{ position: 'absolute', bottom: -110, left: -90, width: 360, height: 360, borderRadius: 180, backgroundColor: 'rgba(61,122,118,0.12)',
        transform: [{ translateY: b.interpolate({ inputRange: [0, 1], outputRange: [0, -50] }) }, { translateX: b.interpolate({ inputRange: [0, 1], outputRange: [0, 30] }) }] }} />
    </View>
  );
}

/** درج جانبي ينزلق من اليمين (للقائمة على الهاتف والآيباد) */
function SlideDrawer({ visible, onClose, children, width = 300, side = 'right' }: { visible: boolean; onClose: () => void; children: React.ReactNode; width?: number; side?: 'left' | 'right' }) {
  const v = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);
  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(v, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
    } else {
      Animated.timing(v, { toValue: 0, duration: 240, easing: Easing.in(Easing.cubic), useNativeDriver: ND }).start(() => setMounted(false));
    }
  }, [visible]);
  if (!mounted) return null;
  const dir = side === 'right' ? 1 : -1;
  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 1000 }}>
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(18,36,34,0.45)', opacity: v }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute', top: 0, bottom: 0, [side]: 0, width, maxWidth: '88%',
          transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [dir * (width + 20), 0] }) }],
          shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 20, elevation: 20,
        } as any}>
        {children}
      </Animated.View>
    </View>
  );
}


const MC_ROLE_AR: Record<string, string> = { Admin: 'مدير النظام', Librarian: 'أمين المكتبة', Student: 'طالب' };
const MC_ROLE_ICON: Record<string, string> = { Admin: '👑', Librarian: '📚', Student: '🎓' };

type Member = { id?: number; name?: string; email?: string; role?: string; qr?: string };

/** بطاقة عضوية رقمية أنيقة (طالب / موظف / مدير) مع رمز QR حقيقي قابل للمسح */
function MemberCard({ member, avatarUrl, qrSize = 190 }: { member: Member; avatarUrl?: string | null; qrSize?: number }) {
  const role = member.role || 'Student';
  const staff = role !== 'Student';
  return (
    <FadeUp style={mcStyles.card}>
      <View style={[mcStyles.top, staff && { backgroundColor: '#B8893A' }]}>
        <View style={mcStyles.topCircleA} /><View style={mcStyles.topCircleB} />
        <Text style={mcStyles.univ}>جامعة الزنتان · ليبيا</Text>
        <Text style={mcStyles.lib}>بطاقة عضوية المكتبة</Text>
      </View>

      <View style={mcStyles.avatarWrap}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={mcStyles.avatar} />
        ) : (
          <View style={[mcStyles.avatar, mcStyles.avatarFallback]}><Text style={{ fontSize: 36 }}>{MC_ROLE_ICON[role] || '🎓'}</Text></View>
        )}
      </View>

      <Text style={mcStyles.name} numberOfLines={1}>{member.name || '—'}</Text>
      <Text style={mcStyles.email} numberOfLines={1}>{member.email || ''}</Text>
      <View style={[mcStyles.badge, staff && { backgroundColor: '#B8893A' }]}>
        <Text style={mcStyles.badgeTxt}>{MC_ROLE_ICON[role]} {MC_ROLE_AR[role] || role}</Text>
      </View>

      <View style={mcStyles.qrBox}>
        {member.qr ? <QRCode value={member.qr} size={qrSize} /> : <View style={{ width: qrSize, height: qrSize, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#8A7650' }}>جاري التحميل...</Text></View>}
      </View>
      <Text style={mcStyles.hint}>يمسح الموظف هذا الرمز للتعرّف على العضو</Text>
      {member.id ? <Text style={mcStyles.id}>رقم العضوية: {String(member.id).padStart(5, '0')}</Text> : null}
    </FadeUp>
  );
}

const mcStyles = StyleSheet.create({
  card: { width: '100%', maxWidth: 340, alignSelf: 'center', backgroundColor: '#FFFEFA', borderRadius: 24, overflow: 'hidden', alignItems: 'center', borderWidth: 1, borderColor: '#E6D8B8', paddingBottom: 18,
    shadowColor: '#765A28', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  top: { width: '100%', height: 96, backgroundColor: '#B8893A', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  topCircleA: { position: 'absolute', width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.10)', top: -50, right: -30 },
  topCircleB: { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(61,122,118,0.30)', bottom: -45, left: -20 },
  univ: { color: '#F1E4C8', fontSize: 13, fontWeight: 'bold' },
  lib: { color: '#FFFEFA', fontSize: 18, fontWeight: '900', marginTop: 3 },
  avatarWrap: { marginTop: -38, padding: 4, borderRadius: 50, backgroundColor: '#FFFEFA' },
  avatar: { width: 76, height: 76, borderRadius: 38, borderWidth: 2.5, borderColor: '#C9A961' },
  avatarFallback: { backgroundColor: '#F5EBD6', alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 8, fontSize: 19, fontWeight: '900', color: '#5A4824', paddingHorizontal: 16 },
  email: { fontSize: 13, color: '#8A7650', marginTop: 2, paddingHorizontal: 16 },
  badge: { marginTop: 8, backgroundColor: '#B8893A', paddingHorizontal: 14, paddingVertical: 4, borderRadius: 12 },
  badgeTxt: { color: '#FFF', fontSize: 13, fontWeight: 'bold' },
  qrBox: { marginTop: 14, padding: 10, backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1.5, borderColor: '#E6D8B8' },
  hint: { marginTop: 8, fontSize: 12, color: '#8A7650' },
  id: { marginTop: 4, fontSize: 13, fontWeight: 'bold', color: '#B8893A' },
});

/* ================= نهاية المكوّنات المدمجة ================= */

const getServerHost = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname || '127.0.0.1';
  const c = Constants as any;
  const hostValue = c.expoConfig?.hostUri || c.expoConfig?.debuggerHost || c.manifest?.debuggerHost || c.manifest2?.extra?.expoClient?.hostUri || '';
  return String(hostValue).split(':')[0] || '127.0.0.1';
};
const HOST = getServerHost();
const API_BASE_URL = `http://${HOST}:5000/api`;
const SERVER_URL = API_BASE_URL.replace(/\/api$/, '');

// توكن المصادقة (يُقرأ من بيانات المستخدم المحفوظة عند الدخول) ويُرسل مع كل طلب
let AUTH_TOKEN = '';
const authHeaders = (): Record<string, string> => (AUTH_TOKEN ? { Authorization: `Bearer ${AUTH_TOKEN}` } : {});

const DEPARTMENTS = [
  'قسم علم التقنية الحيوية', 'قسم علم النبات', 'قسم الكيمياء',
  'قسم علم الحاسوب', 'قسم علم البيئة', 'قسم الجيولوجيا',
  'قسم الرياضيات', 'قسم الأحياء الدقيقة', 'قسم الفيزياء',
  'قسم الإحصاء', 'قسم علم الحيوان',
  'الطب والعلوم الصحية', 'الهندسة والتقنية', 'الزراعة والثروة الحيوانية', 'الإدارة والأعمال',
  'العلوم الاجتماعية والاقتصاد', 'الأدب واللغة', 'التاريخ والجغرافيا', 'الفنون', 'الدين والفلسفة',
  'العلوم الطبيعية العامة', 'مراجع عامة',
  'كتب إسلامية', 'كتب علمية', 'علوم الفلك', 'ثقافة عامة', 'دراسات عليا', 'أبحاث علمية', 'مجلات علمية', 'أوراق بحثية'
];

const C = {
  bg: '#FBF7EE', card: '#FFFEFA', border: '#E6D8B8', soft: '#F5EBD6',
  primary: '#B8893A', dark: '#5A4824', muted: '#8A7650',
  green: '#A98236', red: '#9A6B2F', blue: '#B8893A', gold: '#C9A24A',
};

const notify = (title: string, msg: string = '') => {
  if (Platform.OS === 'web') window.alert(msg ? `${title}\n${msg}` : title);
  else Alert.alert(title, msg);
};

const confirmAction = (title: string, msg: string, okText = 'تأكيد', cancelText = 'إلغاء') =>
  new Promise<boolean>((resolve) => {
    if (Platform.OS === 'web') { resolve(window.confirm(`${title}\n${msg}`)); return; }
    Alert.alert(title, msg, [
      { text: cancelText, style: 'cancel', onPress: () => resolve(false) },
      { text: okText, style: 'destructive', onPress: () => resolve(true) },
    ]);
  });

const apiRequest = async (path: string, method: string, body?: any) => {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data: any = {};
  try { data = await res.json(); } catch (e) {}
  return { ok: res.ok, data };
};

const resolvePdfUrl = (url: string) => {
  if (!url) return '';
  const value = String(url).trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(value)) return value;
  const filePath = value.replace(/^\/?uploads\//i, '').replace(/^\/+/, '');
  return filePath ? `${SERVER_URL}/uploads/${filePath}` : '';
};

const fileExists = async (url: string) => {
  try { const r = await fetch(url, { method: 'HEAD' }); return r.ok; }
  catch (e) { return true; }
};

const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'application/pdf': 'pdf', 'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};

// يضمن وجود اسم بامتداد صحيح (الصور من ImagePicker لا تحتوي name أحياناً)
const safeFileName = (file: any, blobType?: string) => {
  const raw: string = file.name || file.fileName || (file.uri ? String(file.uri).split('?')[0].split('/').pop() : '') || '';
  if (/\.[A-Za-z0-9]{2,5}$/.test(raw)) return raw;
  const mime = file.mimeType || blobType || '';
  return `${raw || 'upload'}.${MIME_EXT[mime] || 'jpg'}`;
};

const uploadPickedFile = async (file: any): Promise<string> => {
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = file.file ? file.file : await (await fetch(file.uri)).blob();
    form.append('file', blob, safeFileName(file, blob.type));
  } else {
    form.append('file', { uri: file.uri, name: safeFileName(file), type: file.mimeType || 'application/octet-stream' } as any);
  }
  const res = await fetch(`${API_BASE_URL}/upload`, { method: 'POST', headers: authHeaders(), body: form });
  let data: any = {};
  try { data = await res.json(); } catch (e) {}
  if (!res.ok) throw new Error(data.error || 'فشل رفع الملف');
  return data.url;
};

const ROLE_ICON: Record<string, string> = { Admin: '👑', Librarian: '📚', Student: '🎓' };

const pick = (o: any, ...keys: string[]) => { for (const k of keys) if (o && o[k] != null && o[k] !== '') return o[k]; return ''; };

const Badge = ({ text, color }: { text: string; color: string }) => (
  <View style={[styles.badge, { backgroundColor: color + '22', borderColor: color + '66' }]}>
    <Text style={[styles.badgeTxt, { color }]}>{text}</Text>
  </View>
);

const Btn = ({ label, onPress, color = C.primary, outline = false, small = false }: any) => (
  <PressFx
    shine={!outline}
    onPress={onPress}
    rippleColor={outline ? color + '33' : 'rgba(255,255,255,0.35)'}
    style={[styles.btn, small && styles.btnSmall, outline ? { borderColor: color, borderWidth: 1.2, backgroundColor: '#F1E4C8' } : { backgroundColor: color }]}>
    <Text style={[styles.btnTxt, small && { fontSize: 13 }, outline && { color: color === C.red ? C.red : '#765A28' }]}>{label}</Text>
  </PressFx>
);

// أيقونة عين مرسومة بالكود (بدون أي مكتبة خارجية)
const EyeIcon = ({ slashed, color = '#8A7650', size = 26 }: { slashed: boolean; color?: string; size?: number }) => (
  <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: size, height: size * 0.62, borderRadius: size, borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size * 0.36, height: size * 0.36, borderRadius: size, backgroundColor: color }} />
    </View>
    {slashed ? <View style={{ position: 'absolute', width: size * 1.2, height: 2.5, backgroundColor: color, transform: [{ rotate: '-45deg' }] }} /> : null}
  </View>
);

const Field = ({ label, value, onChangeText, placeholder, multiline, rtl, keyboardType, secureTextEntry }: any) => {
  const [hidden, setHidden] = useState(true);
  return (
    <View style={{ marginBottom: 10 }}>
      <Text style={[styles.label, { textAlign: rtl ? 'right' : 'left' }]}>{label}</Text>
      <View style={{ position: 'relative', justifyContent: 'center' }}>
        <TextInput
          style={[styles.input, { textAlign: rtl ? 'right' : 'left' }, multiline && { height: 90, textAlignVertical: 'top' }, secureTextEntry && (rtl ? { paddingLeft: 44 } : { paddingRight: 44 })]}
          value={value} onChangeText={onChangeText} placeholder={placeholder}
          placeholderTextColor="#8FA09D" multiline={multiline} keyboardType={keyboardType}
          secureTextEntry={secureTextEntry ? hidden : false} autoCapitalize={secureTextEntry ? 'none' : undefined}
        />
        {secureTextEntry ? (
          <TouchableOpacity style={[{ position: 'absolute', padding: 8 }, rtl ? { left: 6 } : { right: 6 }]} onPress={() => setHidden(!hidden)}>
            <EyeIcon slashed={!hidden} />
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );
};

// ======================= سجل التدقيق + الإحصائيات والتقارير =======================
const T = {
  bg: '#FBF7EE', bgSoft: '#F5EBD6', card: '#FFFEFA', border: '#E6D8B8', gold: '#B8893A', goldDark: '#765A28',
  goldLight: '#C9A961', beigeBtn: '#F1E4C8', text: '#5A4824', muted: '#8A7650', danger: '#9A6B2F',
};

/**
 * شاشتان إضافيتان للوحة المدير:
 *  - AuditPanel : سجل التدقيق (من فعل ماذا ومتى)
 *  - StatsPanel : الأكثر تنزيلاً + إحصائيات رسومية لكل قسم + تصدير التقارير (Excel / PDF)
 */
type Props = { api: string; token: string; rtl?: boolean; isAdmin?: boolean };

const ACTION_AR: Record<string, string> = {
  REGISTER: 'تسجيل حساب', LOGIN: 'تسجيل دخول', LOGIN_FAILED: 'محاولة دخول فاشلة', APPROVE: 'موافقة',
  DELETE: 'حذف', ADD_ACTIVITY: 'إضافة نشاط', DELETE_ACTIVITY: 'حذف نشاط', EXPORT: 'تصدير تقرير',
  ADD_BOOK: 'إضافة كتاب', UPDATE_BOOK: 'تعديل كتاب', CREATE_USER: 'إنشاء حساب موظف', CHANGE_PASSWORD: 'تغيير كلمة المرور',
  RESET_PASSWORD: 'استعادة كلمة المرور', SCAN_MEMBER: 'مسح بطاقة عضو', TOGGLE_ACTIVE: 'تفعيل/تعطيل عضو', UPDATE_SETTINGS: 'تعديل الإعدادات', SETTING: 'تعديل الإعدادات', EDIT_BOOK: 'تعديل كتاب', ADD_PROJECT: 'إضافة مشروع', EDIT_PROJECT: 'تعديل مشروع',
  ADD_CATEGORY: 'إضافة قسم', EDIT_CATEGORY: 'تعديل قسم', DELETE_CATEGORY: 'حذف قسم', ADD_PARTICIPATION: 'طلب مشاركة', REVIEW_PARTICIPATION: 'مراجعة مشاركة',
};
const actionColor = (a: string) =>
  /DELETE|FAILED/.test(a) ? T.danger : /APPROVE|ADD|CREATE/.test(a) ? '#A98236' : T.gold;

const fmt = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  try { return d.toLocaleString('ar-LY', { dateStyle: 'medium', timeStyle: 'short' }); } catch { return d.toISOString().slice(0, 16); }
};

const GoldBtn = ({ label, onPress, light }: { label: string; onPress: () => void; light?: boolean }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [ax.btn, light ? ax.btnLight : ax.btnGold, pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] }]}>
    <Text style={[ax.btnTxt, light && { color: T.goldDark }]}>{label}</Text>
  </Pressable>
);

function useFetch<TData>(url: string, token: string, deps: any[] = []) {
  const [data, setData] = useState<TData | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try {
      const r = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const j = await r.json().catch(() => null);
      if (!r.ok) setErr((j && j.error) || 'تعذر تحميل البيانات'); else setData(j);
    } catch { setErr('تعذر الاتصال بالخادم'); }
    setLoading(false);
  }, [url, token, ...deps]);
  useEffect(() => { load(); }, [load]);
  return { data, loading, err, reload: load };
}

/* ======================= سجل التدقيق ======================= */
export function AuditPanel({ api, token, rtl = true, isAdmin = true }: Props) {
  const [action, setAction] = useState('');
  const { data, loading, err, reload } = useFetch<{ items: any[]; actions: string[] }>(
    `${api}/admin/audit?limit=300${action ? `&action=${encodeURIComponent(action)}` : ''}`, token, [action]);
  const al: any = { textAlign: rtl ? 'right' : 'left' };

  if (!isAdmin) return <View style={ax.card}><Text style={[ax.empty, al]}>🔒 سجل التدقيق متاح لمدير النظام فقط.</Text></View>;

  return (
    <View style={{ gap: 14 }}>
      <View style={ax.card}>
        <Text style={[ax.h2, al]}>🛡️ سجل التدقيق</Text>
        <Text style={[ax.sub, al]}>كل عملية مهمة: من نفّذها، متى، ومن أي جهاز (IP).</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, flexDirection: rtl ? 'row-reverse' : 'row', paddingVertical: 10 }}>
          {['', ...(data?.actions || [])].map((a) => (
            <Pressable key={a || 'all'} onPress={() => setAction(a)} style={[ax.chip, action === a && ax.chipOn]}>
              <Text style={[ax.chipTxt, action === a && { color: '#fff' }]}>{a ? (ACTION_AR[a] || a) : 'الكل'}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 8 }}>
          <GoldBtn light label="🔄 تحديث" onPress={reload} />
        </View>
      </View>

      {loading ? <ActivityIndicator color={T.gold} size="large" /> : err ? <Text style={[ax.err, al]}>{err}</Text> :
        (data?.items || []).length === 0 ? <View style={ax.card}><Text style={[ax.empty, al]}>لا توجد عمليات مسجّلة.</Text></View> :
          (data?.items || []).map((r) => (
            <View key={r.id} style={[ax.card, { padding: 14 }]}>
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <View style={[ax.badge, { backgroundColor: actionColor(r.Action) + '22', borderColor: actionColor(r.Action) + '77' }]}>
                  <Text style={[ax.badgeTxt, { color: actionColor(r.Action) }]}>{ACTION_AR[r.Action] || r.Action}</Text>
                </View>
                <Text style={ax.time}>{fmt(r.CreatedAt)}</Text>
              </View>
              <Text style={[ax.rowMain, al]}>👤 {r.UserName || 'مستخدم غير معروف'}{r.UserEmail ? `  ·  ${r.UserEmail}` : ''}</Text>
              {r.EntityType ? <Text style={[ax.rowSub, al]}>الكيان: {r.EntityType}{r.EntityID ? ` #${r.EntityID}` : ''}</Text> : null}
              {r.Details ? <Text style={[ax.rowSub, al]}>{r.Details}</Text> : null}
              {r.IPAddress ? <Text style={[ax.ip, al]}>IP: {r.IPAddress}</Text> : null}
            </View>
          ))}
    </View>
  );
}

/* ======================= الإحصائيات والتقارير ======================= */
export function StatsPanel({ api, token, rtl = true }: Props) {
  const stats = useFetch<any>(`${api}/admin/stats`, token);
  const top = useFetch<any[]>(`${api}/stats/top-books?limit=10`, '');
  const al: any = { textAlign: rtl ? 'right' : 'left' };
  const dl = (kind: string, ext: 'xlsx' | 'html') => Linking.openURL(`${api}/admin/export/${kind}.${ext}?token=${encodeURIComponent(token)}`).catch(() => {});

  const depts: any[] = stats.data?.by_department || [];
  const maxDl = Math.max(1, ...depts.map((d) => d.downloads));
  const maxBooks = Math.max(1, ...depts.map((d) => d.books));
  const months: any[] = stats.data?.by_month || [];
  const maxM = Math.max(1, ...months.map((m) => m.downloads));
  const topList: any[] = Array.isArray(top.data) ? top.data : [];
  const maxTop = Math.max(1, ...topList.map((b) => b.DownloadsCount));

  return (
    <View style={{ gap: 14 }}>
      {stats.loading ? <ActivityIndicator color={T.gold} size="large" /> : stats.err ? <Text style={[ax.err, al]}>{stats.err}</Text> : (
        <>
          <View style={ax.tiles}>
            {[['📚', stats.data?.books, 'كتاب'], ['🎓', stats.data?.projects, 'مشروع تخرج'], ['👥', stats.data?.members, 'عضو'], ['📥', stats.data?.downloads, 'تنزيل']].map(([i, v, l]: any) => (
              <View key={l} style={ax.tile}><Text style={{ fontSize: 24 }}>{i}</Text><Text style={ax.tileN}>{v ?? 0}</Text><Text style={ax.tileL}>{l}</Text></View>
            ))}
          </View>

          <View style={ax.card}>
            <Text style={[ax.h2, al]}>📊 التنزيلات والكتب لكل قسم</Text>
            {depts.length === 0 ? <Text style={[ax.empty, al]}>لا توجد بيانات بعد.</Text> : depts.map((d) => (
              <View key={d.department} style={{ marginBottom: 12 }}>
                <Text style={[ax.rowMain, al]}>{d.department}</Text>
                <View style={ax.barRow}><View style={[ax.bar, { width: `${Math.max(3, (d.downloads / maxDl) * 100)}%`, backgroundColor: T.gold }]} /><Text style={ax.barVal}>{d.downloads} تنزيل</Text></View>
                <View style={ax.barRow}><View style={[ax.bar, { width: `${Math.max(3, (d.books / maxBooks) * 100)}%`, backgroundColor: '#D8BC78' }]} /><Text style={ax.barVal}>{d.books} كتاب</Text></View>
              </View>
            ))}
          </View>

          <View style={ax.card}>
            <Text style={[ax.h2, al]}>📈 التنزيلات خلال آخر 6 أشهر</Text>
            {months.length === 0 ? <Text style={[ax.empty, al]}>لا توجد تنزيلات بعد.</Text> : (
              <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: 10, height: 170, paddingTop: 10 }}>
                {months.map((m) => (
                  <View key={m.month} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                    <Text style={ax.barVal}>{m.downloads}</Text>
                    <View style={{ width: '70%', height: `${Math.max(4, (m.downloads / maxM) * 78)}%`, backgroundColor: T.gold, borderRadius: 8 }} />
                    <Text style={[ax.barVal, { marginTop: 4 }]}>{m.month.slice(5)}/{m.month.slice(2, 4)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        </>
      )}

      <View style={ax.card}>
        <Text style={[ax.h2, al]}>🏆 الأكثر تنزيلاً</Text>
        {top.loading ? <ActivityIndicator color={T.gold} /> : topList.length === 0 ? <Text style={[ax.empty, al]}>لم يُنزَّل أي كتاب بعد.</Text> : topList.map((b, i) => (
          <View key={b.id} style={{ marginBottom: 12 }}>
            <Text style={[ax.rowMain, al]}>{i + 1}. {b.Title}</Text>
            <Text style={[ax.rowSub, al]}>{b.Department || 'عام'}</Text>
            <View style={ax.barRow}><View style={[ax.bar, { width: `${Math.max(4, (b.DownloadsCount / maxTop) * 100)}%`, backgroundColor: T.gold }]} /><Text style={ax.barVal}>{b.DownloadsCount}</Text></View>
          </View>
        ))}
      </View>

      <View style={ax.card}>
        <Text style={[ax.h2, al]}>🧾 تصدير التقارير</Text>
        <Text style={[ax.sub, al]}>Excel يُنزَّل مباشرة. "PDF" يفتح صفحة جاهزة، اختر منها طباعة ← حفظ كـ PDF.</Text>
        {[['members', '👥 الأعضاء'], ['downloads', '📥 التنزيلات'], ['books', '📚 الكتب']].map(([k, l]) => (
          <View key={k} style={{ flexDirection: rtl ? 'row-reverse' : 'row', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <Text style={[ax.rowMain, { minWidth: 110 }]}>{l}</Text>
            <GoldBtn label="Excel ⬇️" onPress={() => dl(k, 'xlsx')} />
            <GoldBtn light label="PDF 🖨️" onPress={() => dl(k, 'html')} />
          </View>
        ))}
      </View>
    </View>
  );
}

const ax = StyleSheet.create({
  card: { backgroundColor: T.card, borderRadius: 22, padding: 18, borderWidth: 1, borderColor: T.border },
  h2: { fontSize: 20, fontWeight: '900', color: T.goldDark, marginBottom: 6 },
  sub: { fontSize: 14, color: T.muted, lineHeight: 22 },
  empty: { fontSize: 15, color: T.muted, paddingVertical: 8 },
  err: { fontSize: 15, color: T.danger, fontWeight: 'bold' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: T.border, backgroundColor: T.bgSoft },
  chipOn: { backgroundColor: T.gold, borderColor: T.gold },
  chipTxt: { fontSize: 14, fontWeight: 'bold', color: T.goldDark },
  badge: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  badgeTxt: { fontSize: 14, fontWeight: '900' },
  time: { fontSize: 13, color: T.muted },
  rowMain: { fontSize: 16, fontWeight: 'bold', color: T.text, marginTop: 6 },
  rowSub: { fontSize: 14, color: T.muted, marginTop: 2, lineHeight: 21 },
  ip: { fontSize: 12, color: T.muted, marginTop: 4 },
  btn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  btnGold: { backgroundColor: T.gold, borderColor: T.goldLight },
  btnLight: { backgroundColor: T.beigeBtn, borderColor: T.gold },
  btnTxt: { color: '#fff', fontWeight: '900', fontSize: 15 },
  tiles: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: 130, backgroundColor: T.card, borderRadius: 18, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: T.border },
  tileN: { fontSize: 28, fontWeight: '900', color: T.goldDark },
  tileL: { fontSize: 14, color: T.muted, fontWeight: 'bold' },
  barRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginTop: 4 },
  bar: { height: 12, borderRadius: 8 },
  barVal: { fontSize: 13, color: T.muted, fontWeight: 'bold' },
});


// ======================= إدارة الموظفين + الصلاحيات + إعادة تعيين كلمة المرور (للمدير فقط) =======================
const sx = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E6D8B8', padding: 14, marginBottom: 10 },
  title: { fontSize: 16, fontWeight: '900', color: '#765A28' },
  line: { fontSize: 13, color: '#8A7650', marginTop: 2 },
  row: { flexWrap: 'wrap', gap: 6, marginTop: 10 },
  overlay: { flex: 1, backgroundColor: 'rgba(90,72,36,0.45)', alignItems: 'center', justifyContent: 'center', padding: 14 },
  box: { width: '100%', maxWidth: 440, backgroundColor: '#FFFDF5', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#E6D8B8' },
  permRow: { alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1E4C8' },
  box2: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: '#B8893A', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
});

function ResetPasswordModal({ target, rtl, onClose }: { target: any; rtl: boolean; onClose: () => void }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setPw(''); }, [target?.id]);
  const save = async () => {
    if (pw.length < 8) { notify('تنبيه', 'كلمة المرور 8 أحرف على الأقل'); return; }
    setBusy(true);
    const { ok, data } = await apiRequest(`/admin/members/${target.id}/reset-password`, 'POST', { password: pw });
    setBusy(false);
    if (ok) { notify('تم ✅', 'تم تعيين كلمة مرور جديدة. أبلغ صاحب الحساب بها بشكل آمن.'); onClose(); }
    else notify('خطأ ❌', data.error || '');
  };
  return (
    <Modal visible={!!target} transparent animationType="fade" onRequestClose={onClose}>
      <View style={sx.overlay}><View style={sx.box}>
        <Text style={[sx.title, { textAlign: rtl ? 'right' : 'left', marginBottom: 8 }]}>🔑 كلمة مرور جديدة</Text>
        <Text style={[sx.line, { textAlign: rtl ? 'right' : 'left', marginBottom: 10 }]}>{target?.name} · {target?.email}</Text>
        <Field rtl={rtl} label="كلمة المرور الجديدة (8 أحرف على الأقل)" value={pw} onChangeText={setPw} secureTextEntry />
        <View style={{ flexDirection: rtl ? 'row-reverse' : 'row', gap: 8 }}>
          <View style={{ flex: 1 }}><Btn label={busy ? '...' : 'حفظ'} onPress={busy ? undefined : save} /></View>
          <View style={{ flex: 1 }}><Btn outline label="إلغاء" onPress={onClose} /></View>
        </View>
      </View></View>
    </Modal>
  );
}

function StaffPanel({ api, token, rtl, meId, reloadKey, onCard, onCreate, onReset, onChanged }: any) {
  const [list, setList] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [edit, setEdit] = useState<any>(null);
  const [fName, setFName] = useState(''); const [fJob, setFJob] = useState(''); const [fPhone, setFPhone] = useState('');
  const [fDept, setFDept] = useState(''); const [fNotes, setFNotes] = useState('');
  const row: any = { flexDirection: rtl ? 'row-reverse' : 'row' };
  const al: any = { textAlign: rtl ? 'right' : 'left' };
  const H = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const load = useCallback(async () => {
    try {
      const r = await fetch(`${api}/admin/staff`, { headers: H });
      if (r.ok) setList(await r.json());
    } catch (e) {} finally { setLoading(false); }
  }, [api, token]);
  useEffect(() => { load(); }, [load, reloadKey]);

  const openEdit = (m: any) => { setEdit(m); setFName(m.name || ''); setFJob(m.job_title || ''); setFPhone(m.phone || ''); setFDept(m.department || ''); setFNotes(m.notes || ''); };
  const saveEdit = async () => {
    const { ok, data } = await apiRequest(`/admin/staff/${edit.id}`, 'PUT', { name: fName, job_title: fJob, phone: fPhone, department: fDept, notes: fNotes });
    if (ok) { notify('تم ✅', data.message || ''); setEdit(null); load(); onChanged && onChanged(); } else notify('خطأ ❌', data.error || '');
  };
  const toggleActive = async (m: any) => {
    const { ok, data } = await apiRequest(`/admin/members/${m.id}/active`, 'PUT', { active: !m.is_active });
    if (ok) { load(); onChanged && onChanged(); } else notify('خطأ ❌', data.error || '');
  };
  const changeRole = async (m: any) => {
    const next = m.role === 'Admin' ? 'Librarian' : 'Admin';
    const yes = await confirmAction('تغيير الدور', `تحويل ${m.name} إلى ${next === 'Admin' ? 'مدير نظام' : 'أمين مكتبة'}؟`);
    if (!yes) return;
    const { ok, data } = await apiRequest(`/admin/members/${m.id}/role`, 'PUT', { role: next });
    if (ok) { load(); onChanged && onChanged(); } else notify('خطأ ❌', data.error || '');
  };
  const exportStaff = (fmt: 'xlsx' | 'html') => Linking.openURL(`${api}/admin/export/staff.${fmt}?token=${encodeURIComponent(token)}`);
  const fmtD = (d: any) => { try { return d ? new Date(d).toLocaleDateString(rtl ? 'ar' : 'en-GB') : '—'; } catch (e) { return '—'; } };

  if (loading) return <ActivityIndicator color={C.primary} style={{ marginTop: 30 }} />;
  return (
    <>
      <View style={[{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }, row]}>
        <Text style={[sx.title, { fontSize: 18 }]}>🧑‍💼 الموظفون ({list.length})</Text>
        <Btn label="+ إنشاء حساب موظف" onPress={onCreate} />
      </View>
      <View style={[{ gap: 8, marginBottom: 12 }, row]}>
        <Btn small outline label="⬇ تقرير الموظفين (Excel)" onPress={() => exportStaff('xlsx')} />
        <Btn small outline label="🖨️ طباعة / PDF" onPress={() => exportStaff('html')} />
      </View>
      {list.length === 0 ? <Text style={[sx.line, al]}>لا يوجد موظفون بعد.</Text> : list.map(m => (
        <View key={m.id} style={sx.card}>
          <View style={[{ alignItems: 'center', gap: 10 }, row]}>
            <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 22 }}>{m.role === 'Admin' ? '👑' : '📚'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[sx.title, al]}>{m.name}</Text>
              <Text style={[sx.line, al]}>{m.email}</Text>
            </View>
            <Badge text={m.role === 'Admin' ? 'مدير' : 'أمين مكتبة'} color={C.primary} />
            {!m.is_active ? <Badge text="معطّل" color={C.red} /> : null}
          </View>
          <Text style={[sx.line, al, { marginTop: 8 }]}>{[m.job_title, m.department, m.phone].filter(Boolean).join('  •  ') || 'لم تُسجَّل بيانات وظيفية بعد'}</Text>
          <Text style={[sx.line, al]}>آخر دخول: {fmtD(m.last_login_at)}  |  عمليات آخر 30 يوماً: {m.actions_30d || 0}</Text>
          <View style={[sx.row, row]}>
            <Btn small label="🪪 البطاقة و QR" onPress={() => onCard(m)} />
            <Btn small outline label="✏️ بيانات الموظف" onPress={() => openEdit(m)} />
            {m.id !== meId ? <Btn small outline label="🔑 كلمة مرور جديدة" onPress={() => onReset(m)} /> : null}
            {m.id !== meId ? <Btn small outline label={m.role === 'Admin' ? '⬇ تحويل لأمين مكتبة' : '⬆ ترقية لمدير'} onPress={() => changeRole(m)} /> : null}
            {m.id !== meId ? <Btn small outline label={m.is_active ? '⛔ تعطيل' : '✔ تفعيل'} onPress={() => toggleActive(m)} /> : null}
          </View>
        </View>
      ))}
      <Modal visible={!!edit} transparent animationType="fade" onRequestClose={() => setEdit(null)}>
        <View style={sx.overlay}><View style={sx.box}>
          <Text style={[sx.title, al, { marginBottom: 10 }]}>✏️ بيانات الموظف</Text>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Field rtl={rtl} label="الاسم" value={fName} onChangeText={setFName} />
            <Field rtl={rtl} label="المسمى الوظيفي" value={fJob} onChangeText={setFJob} />
            <Field rtl={rtl} label="رقم الهاتف" value={fPhone} onChangeText={setFPhone} keyboardType="phone-pad" />
            <Field rtl={rtl} label="القسم / الإدارة" value={fDept} onChangeText={setFDept} />
            <Field rtl={rtl} label="ملاحظات" value={fNotes} onChangeText={setFNotes} multiline />
            <View style={[{ gap: 8 }, row]}>
              <View style={{ flex: 1 }}><Btn label="حفظ" onPress={saveEdit} /></View>
              <View style={{ flex: 1 }}><Btn outline label="إلغاء" onPress={() => setEdit(null)} /></View>
            </View>
          </ScrollView>
        </View></View>
      </Modal>
    </>
  );
}

function PermissionsPanel({ api, token, rtl }: any) {
  const [items, setItems] = useState<{ key: string; label: string; allowed: boolean }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const row: any = { flexDirection: rtl ? 'row-reverse' : 'row' };
  const al: any = { textAlign: rtl ? 'right' : 'left' };
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${api}/admin/permissions`, { headers: { Authorization: `Bearer ${token}` } });
        if (r.ok) { const j = await r.json(); setItems(j.catalog || []); }
      } catch (e) {} finally { setLoading(false); }
    })();
  }, [api, token]);
  const toggle = (k: string) => setItems(items.map(i => i.key === k ? { ...i, allowed: !i.allowed } : i));
  const save = async () => {
    setSaving(true);
    const perms: Record<string, boolean> = {};
    items.forEach(i => { perms[i.key] = i.allowed; });
    const { ok, data } = await apiRequest('/admin/permissions', 'PUT', { permissions: perms });
    setSaving(false);
    if (ok) notify('تم ✅', 'تم حفظ صلاحيات الموظفين. تسري فوراً على كل أمناء المكتبة.'); else notify('خطأ ❌', data.error || '');
  };
  if (loading) return <ActivityIndicator color={C.primary} style={{ marginTop: 30 }} />;
  return (
    <>
      <Text style={[sx.title, al, { fontSize: 18, marginBottom: 4 }]}>🔐 صلاحيات الموظفين (أمناء المكتبة)</Text>
      <Text style={[sx.line, al, { marginBottom: 12 }]}>فعّل ما يستطيع الموظف فعله في واجهته. الاطلاع على الطلبة والموظفين وبطاقات QR وسجل التنزيلات وسجل التدقيق والإعدادات للمدير فقط ولا يمكن منحها.</Text>
      <View style={sx.card}>
        {items.map(i => (
          <TouchableOpacity key={i.key} activeOpacity={0.7} onPress={() => toggle(i.key)} style={[sx.permRow, row]}>
            <View style={[sx.box2, i.allowed && { backgroundColor: C.primary }]}>{i.allowed ? <Text style={{ color: '#fff', fontWeight: '900' }}>✓</Text> : null}</View>
            <Text style={[{ flex: 1, fontSize: 14, fontWeight: '700', color: '#5A4824' }, al]}>{i.label}</Text>
            <Text style={{ fontSize: 11, color: '#8A7650' }}>{i.key}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Btn label={saving ? 'جاري الحفظ...' : 'حفظ الصلاحيات'} onPress={saving ? undefined : save} />
    </>
  );
}

export default function AdminDashboard() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const [lang, setLang] = useState<'ar' | 'en'>('ar');
  const rtl = lang === 'ar';
  const t = (ar: string, en: string) => (rtl ? ar : en);
  const row: any = { flexDirection: rtl ? 'row-reverse' : 'row' };
  const al: any = { textAlign: rtl ? 'right' : 'left' };

  type Nav = 'dashboard' | 'books' | 'projects' | 'pending' | 'members' | 'staff' | 'permissions' | 'activities' | 'downloads' | 'stats' | 'audit' | 'categories' | 'guestProfile';
  const [activeNav, setActiveNav] = useState<Nav>('dashboard');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('all');

  const [books, setBooks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [activityRequests, setActivityRequests] = useState<any[]>([]);
  const [downloadsLog, setDownloadsLog] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [memberFilter, setMemberFilter] = useState<'all' | 'Student' | 'Librarian' | 'Admin'>('all');
  const [myQr, setMyQr] = useState('');
  const [memberModal, setMemberModal] = useState<any>(null);   // بطاقة عضو (من القائمة أو من المسح)
  const [staffModal, setStaffModal] = useState(false);
  const [resetTarget, setResetTarget] = useState<any>(null);
  const [sJob, setSJob] = useState(''); const [sPhone, setSPhone] = useState('');
  const [sName, setSName] = useState(''); const [sEmail, setSEmail] = useState('');
  const [sPass, setSPass] = useState(''); const [sRole, setSRole] = useState<'Librarian' | 'Admin'>('Librarian');
  const [scanMode, setScanMode] = useState<'isbn' | 'member'>('isbn');
  const scanLock = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [currentUser, setCurrentUser] = useState<any>(null);
  const [libraryProfile, setLibraryProfile] = useState<any>({ library_title: 'مكتبة جامعة الزنتان', hero_subtitle: 'كلية العلوم - جامعة الزنتان', university_about: '', library_about: '', mission: '', vision: '', website_url: 'https://uoz.edu.ly' });
  const [menuVisible, setMenuVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [passwordModal, setPasswordModal] = useState(false);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [qrModal, setQrModal] = useState(false);

  const [viewer, setViewer] = useState<{ url: string; title: string } | null>(null);

  const [bookModal, setBookModal] = useState(false);
  const [editingBookId, setEditingBookId] = useState<number | null>(null);
  const [bookTitle, setBookTitle] = useState('');
  const [bookAuthor, setBookAuthor] = useState('');
  const [bookIsbn, setBookIsbn] = useState('');
  const [bookIssueDate, setBookIssueDate] = useState('');
  const [bookDept, setBookDept] = useState(DEPARTMENTS[0]);
  const [bookFile, setBookFile] = useState<any>(null);
  const [bookImage, setBookImage] = useState<any>(null); // إضافة حالة صورة الكتاب
  const [bookCat, setBookCat] = useState<number | null>(null);
  const [bookAvail, setBookAvail] = useState(true);
  const [bookNote, setBookNote] = useState('');
  const [categories, setCategories] = useState<any[]>([]);
  const [catModal, setCatModal] = useState(false);
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [catName, setCatName] = useState('');
  const [catImage, setCatImage] = useState<any>(null);   // ملف جديد أو 'REMOVE' أو null
  const [catCurrentImg, setCatCurrentImg] = useState('');
  const [scannerVisible, setScannerVisible] = useState(false);

  const [projectModal, setProjectModal] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<number | null>(null);
  const [projTitle, setProjTitle] = useState('');
  const [projStudents, setProjStudents] = useState('');
  const [projSupervisor, setProjSupervisor] = useState('');
  const [projYear, setProjYear] = useState('2026');
  const [projDept, setProjDept] = useState(DEPARTMENTS[3]);
  const [projFile, setProjFile] = useState<any>(null);
  const [projImage, setProjImage] = useState<any>(null);

  const [activityModal, setActivityModal] = useState(false);
  const [actTitle, setActTitle] = useState('');
  const [actDesc, setActDesc] = useState('');
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const [actDate, setActDate] = useState(todayStr());
  const [actImage, setActImage] = useState<any>(null);
  const [actDept, setActDept] = useState('');
  const [confPass, setConfPass] = useState('');
  const [pwStep, setPwStep] = useState<1 | 2>(1);
  const [pwBusy, setPwBusy] = useState(false);
  const [requireUpload, setRequireUpload] = useState(false);

  const fetchAllData = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem('userData');
      if (stored) {
        const u = JSON.parse(stored); setCurrentUser(u); AUTH_TOKEN = u?.token || '';
        const r = String(u?.role || '').toLowerCase();
        if (r === 'librarian') { router.replace('/Staff'); return; }   // الموظف له واجهته الخاصة
        if (r !== 'admin') { router.replace('/home'); return; }
      }

      const [rb, rp, ra] = await Promise.all([
        fetch(`${API_BASE_URL}/admin/books`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/admin/projects`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/activities`),
      ]);
      if (rb.ok) setBooks(await rb.json());
      if (rp.ok) setProjects(await rp.json());
      if (ra.ok) setActivities(await ra.json());
      try { const rr = await fetch(`${API_BASE_URL}/admin/activity-participation`, { headers: authHeaders() }); if (rr.ok) setActivityRequests(await rr.json()); } catch (e) {}
      try {
        const rd = await fetch(`${API_BASE_URL}/admin/downloads`, { headers: authHeaders() });
        if (rd.ok) { const dl = await rd.json(); setDownloadsLog(Array.isArray(dl) ? dl : []); }
      } catch (e) {}
      try {
        const rm = await fetch(`${API_BASE_URL}/admin/members`, { headers: authHeaders() });
        if (rm.ok) { const ml = await rm.json(); setMembers(Array.isArray(ml) ? ml : []); }
      } catch (e) {}
      try {
        const rprofile = await fetch(`${API_BASE_URL}/public/library-profile`);
        if (rprofile.ok) setLibraryProfile(await rprofile.json());
      } catch (e) {}
      try {
        const rcat = await fetch(`${API_BASE_URL}/categories`);
        if (rcat.ok) { const cl = await rcat.json(); setCategories(Array.isArray(cl) ? cl : []); }
      } catch (e) {}
      try {
        const rs = await fetch(`${API_BASE_URL}/settings`);
        if (rs.ok) { const j = await rs.json(); setRequireUpload(!!j.require_upload_for_download); }
      } catch (e) {}
      try {
        const rq = await fetch(`${API_BASE_URL}/me/qr`, { headers: authHeaders() });
        if (rq.ok) { const q = await rq.json(); setMyQr(q.qr || ''); }
      } catch (e) {}
    } catch (e) {
      notify(t('خطأ شبكة', 'Network error'), t('تعذر الاتصال بالسيرفر', 'Cannot reach server'));
    } finally {
      setLoading(false); setRefreshing(false);
    }
  }, [lang]);

  useEffect(() => { fetchAllData(); }, [fetchAllData]);
  // تحديث تلقائي كل 30 ثانية حتى يظهر الطلبة الجدد دون إعادة فتح الصفحة
  useEffect(() => {
    const id = setInterval(() => { fetchAllData(); }, 30000);
    return () => clearInterval(id);
  }, [fetchAllData]);

  const closePasswordModal = () => { setPasswordModal(false); setPwStep(1); setOldPass(''); setNewPass(''); setConfPass(''); };

  // الخطوة 1: التحقق من كلمة المرور الحالية
  const verifyCurrentPassword = async () => {
    setPwBusy(true);
    try {
      const { ok, data } = await apiRequest('/password/request-code', 'POST', {});
      if (ok) { setOldPass(''); setPwStep(2); notify(t('تم الإرسال', 'Sent'), t('أُرسل كود التحقق إلى بريدك (صالح 10 دقائق).', 'A verification code was emailed to you (valid 10 minutes).')); }
      else notify(t('خطأ ❌', 'Error ❌'), data.error || t('تعذر إرسال الكود', 'Could not send the code'));
    } catch (e) { notify(t('خطأ', 'Error'), t('تعذر الاتصال بالخادم', 'Cannot reach server')); }
    finally { setPwBusy(false); }
  };

  // الخطوة 2: الجديدة + التأكيد
  const handleChangePassword = async () => {
    if (newPass.length < 8) { notify(t('تنبيه', 'Notice'), t('كلمة المرور الجديدة 8 أحرف على الأقل', 'New password must be 8+ characters')); return; }
    if (newPass !== confPass) { notify(t('تنبيه', 'Notice'), t('تأكيد كلمة المرور غير مطابق', 'Passwords do not match')); return; }
    setPwBusy(true);
    try {
      const { ok, data } = await apiRequest('/users/change-password', 'PUT', { code: oldPass.trim(), new_password: newPass });
      if (ok) { notify(t('تم بنجاح ✅', 'Done ✅'), t('تم تغيير كلمة المرور بنجاح', 'Password changed')); closePasswordModal(); }
      else notify(t('خطأ ❌', 'Error ❌'), data.error || t('فشل تغيير كلمة المرور', 'Failed'));
    } catch (e) { notify(t('خطأ', 'Error'), t('تعذر الاتصال بالخادم', 'Cannot reach server')); }
    finally { setPwBusy(false); }
  };

  const toggleUploadRule = async () => {
    const { ok, data } = await apiRequest('/admin/settings', 'PUT', { require_upload_for_download: !requireUpload });
    if (ok) {
      setRequireUpload(!!data.require_upload_for_download);
      notify(t('تم ✅', 'Done ✅'), data.require_upload_for_download ? t('تم تفعيل شرط كتاب مقابل كتاب', 'Upload-to-download enabled') : t('تم إيقاف الشرط', 'Rule disabled'));
    } else notify(t('خطأ ❌', 'Error ❌'), data.error || '');
  };

  const pendingBooks = books.filter(b => !b.IsApproved);
  const pendingProjects = projects.filter(p => !p.IsApproved);
  const pendingActivityRequests = activityRequests.filter(r => r.Status === 'Pending');
  const pendingCount = pendingBooks.length + pendingProjects.length + pendingActivityRequests.length;
  const isAdmin = currentUser?.role === 'Admin';
  const studentsCount = members.filter(m => m.role === 'Student').length;
  const isNewMember = (m: any) => !!m.created_at && Date.now() - new Date(m.created_at).getTime() < 7 * 86400000;
  const newMembersCount = members.filter(isNewMember).length;
  const totalDownloads = books.reduce((s, b) => s + (b.DownloadsCount || 0), 0);

  const booksByDept = useMemo(() => {
    const m: Record<string, number> = {};
    books.forEach(b => { const d = b.Department || t('غير محدد', 'Unspecified'); m[d] = (m[d] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]);
  }, [books, lang]);

  const q = search.trim().toLowerCase();
  const match = (...vals: any[]) => !q || vals.some(v => String(v || '').toLowerCase().includes(q));
  const filteredBooks = books.filter(b => (deptFilter === 'all' || b.Department === deptFilter) && match(b.Title, b.Author, b.ISBN, b.Department));
  const filteredProjects = projects.filter(p => (deptFilter === 'all' || p.Department === deptFilter) && match(p.Title, p.Students, p.Supervisor, p.Department, p.Year));
  const filteredDownloads = downloadsLog.filter(d => match(d.BookTitle, d.StudentName, d.StudentEmail));
  const filteredActivities = activities.filter(a => match(a.Title, a.Description));

  const openFile = async (url: string, title: string, bookId?: number) => {
    if (!url) { notify(t('تنبيه', 'Notice'), t('لا يوجد ملف مرفق', 'No file attached')); return; }
    const base = resolvePdfUrl(url);
    const full = base.startsWith(SERVER_URL) && AUTH_TOKEN ? `${base}?token=${encodeURIComponent(AUTH_TOKEN)}` : base;
    if (full.startsWith(SERVER_URL) && !(await fileExists(full))) {
      notify(t('الملف غير موجود', 'File not found'), t('ارفع الملف من جديد.', 'Upload again.'));
      return;
    }
    if (bookId) {
      fetch(`${API_BASE_URL}/books/${bookId}/download`, { method: 'POST', headers: authHeaders() }).then(fetchAllData).catch(() => {});
    }
    if (Platform.OS === 'web') setViewer({ url: full, title });
    else Linking.openURL(full).catch(() => notify(t('خطأ', 'Error'), t('تعذر فتح الملف', 'Cannot open')));
  };

  const openBookForm = (b?: any) => {
    setEditingBookId(b ? b.id : null);
    setBookTitle(b ? pick(b, 'Title') : ''); setBookAuthor(b ? pick(b, 'Author') : '');
    setBookIsbn(b ? pick(b, 'ISBN') : ''); setBookIssueDate(b ? String(b.PublicationDate || (b.PublicationYear ? `${b.PublicationYear}-01-01` : '')) : `${new Date().getFullYear()}-01-01`); setBookDept(b?.Department || DEPARTMENTS[0]);
    setBookFile(null);
    setBookImage(null);
    setBookCat(b?.category_id ?? null);
    setBookAvail(b ? b.is_available !== false : true);
    setBookNote(b?.unavailable_note || '');
    setBookModal(true);
  };

  const handleSaveBook = async () => {
    if (!bookTitle.trim()) { notify(t('تنبيه', 'Notice'), t('املأ حقل عنوان الكتاب', 'Fill in the book title')); return; }
    if (!bookAuthor.trim()) { notify(t('تنبيه', 'Notice'), t('املأ حقل المؤلف', 'Fill in the author')); return; }
    if (!/^\d{4}$/.test((bookIssueDate || '').slice(0, 4))) { notify(t('تنبيه', 'Notice'), t('اختر سنة النشر', 'Select a publication year')); return; }
    if (!editingBookId && !bookFile) { notify(t('تنبيه', 'Notice'), t('املأ حقل ملف PDF', 'Choose the PDF file')); return; }
    setSaving(true);
    try {
      const pdfUrl = bookFile ? await uploadPickedFile(bookFile) : '';
      const imageUrl = bookImage ? await uploadPickedFile(bookImage) : ''; // رفع صورة الغلاف اختياريًا

      const payload = {
        title: bookTitle, author: bookAuthor, isbn: bookIsbn.trim() || null, department: bookDept,
        publication_year: Number((bookIssueDate || '').slice(0, 4)) || new Date().getFullYear(), publication_date: bookIssueDate.trim() || null, pdf_url: pdfUrl, image_url: imageUrl,
        category_id: bookCat, is_available: bookAvail, unavailable_note: bookAvail ? '' : bookNote.trim(),
        user_id: currentUser?.id, is_admin: true,
      };
      const { ok, data } = editingBookId
        ? await apiRequest(`/books/${editingBookId}`, 'PUT', payload)
        : await apiRequest('/books', 'POST', payload);
      if (ok) {
        notify(t('تم ✅', 'Done ✅'), editingBookId ? t('تم تعديل الكتاب', 'Updated') : t('تمت إضافة الكتاب', 'Added'));
        setBookModal(false); setEditingBookId(null); setBookFile(null); setBookImage(null);
        await fetchAllData(); setActiveNav('books'); setDeptFilter('all');
      } else notify(t('خطأ ❌', 'Error ❌'), data.error || t('فشل الحفظ', 'Failed'));
    } catch (e: any) {
      notify(t('خطأ', 'Error'), e?.message || t('تعذر الاتصال', 'Connection failed'));
    } finally { setSaving(false); }
  };

  const openProjectForm = (p?: any) => {
    setEditingProjectId(p ? p.id : null);
    setProjTitle(p ? pick(p, 'Title') : ''); setProjStudents(p ? pick(p, 'Students') : '');
    setProjSupervisor(p ? pick(p, 'Supervisor') : ''); setProjYear(p ? String(pick(p, 'Year') || '2026') : '2026');
    setProjDept(p?.Department || DEPARTMENTS[3]); setProjFile(null); setProjImage(null);
    setProjectModal(true);
  };

  const handleSaveProject = async () => {
    if (!projTitle.trim()) { notify(t('تنبيه', 'Notice'), t('املأ حقل عنوان المشروع', 'Fill in project title')); return; }
    if (!projStudents.trim()) { notify(t('تنبيه', 'Notice'), t('املأ حقل أسماء الطلبة', 'Fill in student names')); return; }
    if (!projSupervisor.trim()) { notify(t('تنبيه', 'Notice'), t('املأ حقل المشرف', 'Fill in supervisor')); return; }
    if (!/^\d{4}$/.test(projYear.trim())) { notify(t('تنبيه', 'Notice'), t('اختر سنة المشروع', 'Select project year')); return; }
    if (!editingProjectId && !projFile) { notify(t('تنبيه', 'Notice'), t('املأ حقل ملف PDF', 'Choose the PDF file')); return; }
    setSaving(true);
    try {
      const pdfUrl = projFile ? await uploadPickedFile(projFile) : '';
      const imageUrl = projImage ? await uploadPickedFile(projImage) : '';
      const payload = {
        title: projTitle, students: projStudents, supervisor: projSupervisor,
        year: projYear, department: projDept, pdf_url: pdfUrl, image_url: imageUrl,
        user_id: currentUser?.id, is_admin: true,
      };
      const { ok, data } = editingProjectId
        ? await apiRequest(`/projects/${editingProjectId}`, 'PUT', payload)
        : await apiRequest('/projects', 'POST', payload);
      if (ok) {
        notify(t('نجاح ✅', 'Success ✅'), editingProjectId ? t('تم تعديل المشروع', 'Updated') : t('تم النشر', 'Published'));
        setProjectModal(false); setEditingProjectId(null); setProjFile(null); setProjImage(null);
        await fetchAllData(); setActiveNav('projects'); setDeptFilter('all');
      } else notify(t('خطأ ❌', 'Error ❌'), data.error || t('فشل الحفظ', 'Failed'));
    } catch (e: any) {
      notify(t('خطأ', 'Error'), e?.message || t('تعذر الاتصال', 'Connection failed'));
    } finally { setSaving(false); }
  };

  const handleAddActivity = async () => {
    if (!actTitle.trim()) { notify(t('تنبيه', 'Notice'), t('أدخل عنوان النشاط', 'Enter title')); return; }
    if (actDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(actDate.trim())) { notify(t('تنبيه', 'Notice'), t('اكتب التاريخ بصيغة 2026-11-30', 'Use format YYYY-MM-DD')); return; }
    setSaving(true);
    try {
      const imageUrl = actImage ? await uploadPickedFile(actImage) : '';
      const { ok, data } = await apiRequest('/activities', 'POST', { title: actTitle, description: actDesc, date: actDate.trim(), image_url: imageUrl, department: actDept });
      if (ok) {
        notify(t('نجاح ✅', 'Success ✅'), t('تمت إضافة النشاط وسيظهر في صفحة التعريف بالمكتبة', 'Added'));
        setActTitle(''); setActDesc(''); setActDate(todayStr()); setActImage(null); setActDept(''); setActivityModal(false); fetchAllData();
      } else notify(t('خطأ ❌', 'Error ❌'), data.error || t('فشل الإضافة', 'Failed'));
    } catch (e: any) { notify(t('خطأ', 'Error'), e?.message || t('تعذر الاتصال', 'Connection failed')); }
    finally { setSaving(false); }
  };

  const handleApprove = async (type: 'book' | 'project', id: number) => {
    const { ok, data } = await apiRequest(`/admin/approve/${type}/${id}`, 'PUT');
    if (ok) { notify(t('نجاح ✅', 'Success ✅'), t('تم القبول والنشر', 'Approved')); fetchAllData(); }
    else notify(t('خطأ', 'Error'), data.error || '');
  };

  const reviewActivityRequest = async (id: number, status: 'Approved' | 'Rejected') => {
    const { ok, data } = await apiRequest(`/admin/activity-participation/${id}`, 'PUT', { status });
    if (ok) { notify(t('تم تحديث الطلب', 'Request updated'), data.message || ''); await fetchAllData(); }
    else notify(t('خطأ ❌', 'Error ❌'), data.error || '');
  };

  const handleDelete = async (type: 'book' | 'project' | 'activity', id: number, name: string) => {
    const yes = await confirmAction(t('تأكيد الحذف', 'Confirm delete'), t(`هل تريد حذف "${name}" نهائياً؟`, `Delete "${name}"?`), t('حذف', 'Delete'), t('إلغاء', 'Cancel'));
    if (!yes) return;
    const { ok, data } = type === 'activity'
      ? await apiRequest(`/activities/${id}`, 'DELETE')
      : await apiRequest(`/admin/delete/${type}/${id}`, 'DELETE');
    if (ok) { notify(t('تم الحذف', 'Deleted'), ''); fetchAllData(); }
    else notify(t('خطأ ❌', 'Error ❌'), data.error || '');
  };

  const pickDocument = async (target: 'book' | 'project') => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        target === 'book' ? setBookFile(result.assets[0]) : setProjFile(result.assets[0]);
      }
    } catch (e) { notify(t('خطأ', 'Error'), t('تعذر اختيار الملف', 'Cannot pick file')); }
  };

  // اختيار صورة الغلاف اختيارياً للكتاب
  const pickBookImage = async (target: 'book' | 'project' | 'activity' | 'category' | 'avatar' = 'book') => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        if (target === 'avatar') {
          const avatarUrl = await uploadPickedFile(result.assets[0]);
          const { ok, data } = await apiRequest('/me/profile', 'PUT', { avatar_url: avatarUrl });
          if (!ok) throw new Error(data.error || 'تعذر حفظ الصورة');
          const updated = { ...currentUser, avatar_url: avatarUrl };
          setCurrentUser(updated);
          await AsyncStorage.setItem('userData', JSON.stringify(updated));
          notify('تم ✅', 'تم تحديث صورة المدير');
        } else if (target === 'book') setBookImage(result.assets[0]);
        else if (target === 'project') setProjImage(result.assets[0]);
        else if (target === 'category') setCatImage(result.assets[0]);
        else setActImage(result.assets[0]);
      }
    } catch (e) { notify('خطأ', 'تعذر اختيار الصورة'); }
  };


  const saveLibraryProfile = async () => {
    setSaving(true);
    const { ok, data } = await apiRequest('/admin/library-profile', 'PUT', libraryProfile);
    setSaving(false);
    if (ok) notify('تم ✅', data.message || 'تم حفظ تعريف المكتبة');
    else notify('خطأ ❌', data.error || 'تعذر الحفظ');
  };

  const renderLibraryProfile = () => (
    <View style={styles.panel}>
      <Text style={[styles.sectionTitle, al]}>✏️ تعديل واجهة الضيف والتعريف بالمكتبة</Text>
      <Btn outline label={t('معاينة صفحة الضيف', 'Preview guest page')} onPress={() => router.push('/about')} />
      <Text style={[styles.hint, al]}>هذه البيانات تظهر للزوار في صفحة «التعريف بالمكتبة» بعد الحفظ.</Text>
      {([
        ['library_title', 'عنوان الواجهة'],
        ['hero_subtitle', 'العنوان الفرعي'],
        ['university_about', 'نبذة عن الجامعة'],
        ['library_about', 'نبذة عن المكتبة'],
        ['mission', 'رسالة المكتبة'],
        ['vision', 'رؤية المكتبة'],
        ['website_url', 'رابط موقع الجامعة'],
      ] as const).map(([key, label]) => (
        <View key={key} style={{ marginTop: 10 }}>
          <Text style={[styles.label, al]}>{label}</Text>
          <TextInput
            value={String(libraryProfile[key] || '')}
            onChangeText={(v) => setLibraryProfile((old: any) => ({ ...old, [key]: v }))}
            multiline={key.includes('about') || key === 'mission' || key === 'vision'}
            style={[styles.input, al, (key.includes('about') || key === 'mission' || key === 'vision') && { minHeight: 90, textAlignVertical: 'top' }]}
            placeholder={label}
          />
        </View>
      ))}
      <View style={{ marginTop: 14 }}><Btn label={saving ? 'جاري الحفظ...' : '💾 حفظ واجهة الضيف'} onPress={saving ? undefined : saveLibraryProfile} /></View>
    </View>
  );

  const openScanner = async (mode: 'isbn' | 'member' = 'isbn') => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    if (status !== 'granted') { notify(t('تنبيه', 'Notice'), t('يلزم السماح بالكاميرا', 'Camera permission required')); return; }
    scanLock.current = false;
    setScanMode(mode);
    setScannerVisible(true);
  };

  const handleLogout = async () => {
    try { await apiRequest('/logout', 'POST'); } catch (e) {}
    await AsyncStorage.removeItem('userData');
    router.replace('/index');
  };

  const goNav = (n: Nav) => { setActiveNav(n); setDeptFilter('all'); setSearch(''); setMenuVisible(false); };

  const NAV: { key: Nav; icon: string; ar: string; en: string; count?: number }[] = [
    { key: 'dashboard', icon: '📊', ar: 'لوحة التحكم', en: 'Dashboard' },
    { key: 'books', icon: '📚', ar: 'الكتب', en: 'Books', count: books.length },
    { key: 'projects', icon: '🎓', ar: 'مشاريع التخرج', en: 'Projects', count: projects.length },
    { key: 'pending', icon: '⏳', ar: 'الطلبات المعلقة', en: 'Pending', count: pendingCount },
    { key: 'members', icon: '👥', ar: 'الأعضاء والبطاقات', en: 'Members', count: members.length },
    { key: 'staff', icon: '🧑‍💼', ar: 'الموظفون', en: 'Staff', count: members.filter(m => m.role !== 'Student').length },
    { key: 'permissions', icon: '🔐', ar: 'صلاحيات الموظفين', en: 'Permissions' },
    { key: 'categories', icon: '🗂️', ar: 'أقسام الكتب', en: 'Categories', count: categories.length },
    { key: 'guestProfile', icon: '🌐', ar: 'واجهة الضيف والتعريف', en: 'Guest page' },
    { key: 'activities', icon: '🏛️', ar: 'الأنشطة', en: 'Activities', count: activities.length },
    { key: 'downloads', icon: '📥', ar: 'التنزيلات', en: 'Downloads' },
    { key: 'stats', icon: '📈', ar: 'الإحصائيات والتقارير', en: 'Stats & Reports' },
    { key: 'audit', icon: '🛡️', ar: 'سجل التدقيق', en: 'Audit Log' },
  ];

  const StatCard = ({ icon, value, label, color, onPress }: any) => (
    <Still style={{ flexGrow: 1, flexBasis: isWide ? 190 : '47%' }}>
      <PressFx sparkle onPress={onPress} style={styles.statCard} rippleColor={color + '33'}>
        <View style={[styles.statIcon, { backgroundColor: color + '22' }]}><Text style={{ fontSize: 24 }}>{icon}</Text></View>
        <Text style={styles.statNum}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </PressFx>
    </Still>
  );

  const SectionHeader = ({ title, actionLabel, onAction }: any) => (
    <View style={[styles.sectionHeader, row]}>
      <Text style={[styles.sectionTitle, al]}>{title}</Text>
      {actionLabel ? <Btn label={actionLabel} onPress={onAction} /> : null}
    </View>
  );

  const Empty = ({ text }: { text: string }) => (
    <View style={styles.empty}><Text style={{ fontSize: 36 }}>🗂️</Text><Text style={styles.emptyTxt}>{text}</Text></View>
  );

  const ItemCard = ({ icon, title, lines, badges, actions, image }: any) => (
    <Still>
    <View style={[styles.itemCard, row]}>
      {image ? <Image source={{ uri: image }} style={styles.itemThumb} resizeMode="cover" /> : <View style={styles.itemIcon}><Text style={{ fontSize: 24 }}>{icon}</Text></View>}
      <View style={{ flex: 1, marginHorizontal: 10 }}>
        <Text style={[styles.itemTitle, al]} numberOfLines={2}>{title}</Text>
        {lines.filter(Boolean).map((l: string, i: number) => <Text key={i} style={[styles.itemLine, al]} numberOfLines={2}>{l}</Text>)}
        <View style={[{ flexWrap: 'wrap', gap: 6, marginTop: 6 }, row]}>{badges}</View>
        <View style={[{ flexWrap: 'wrap', gap: 6, marginTop: 10 }, row]}>{actions}</View>
      </View>
    </View>
    </Still>
  );

  const DeptChips = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
      contentContainerStyle={[{ gap: 6 }, row]}>
      {['all', ...DEPARTMENTS].map(d => (
        <TouchableOpacity key={d} onPress={() => setDeptFilter(d)}
          style={[styles.chip, deptFilter === d && { backgroundColor: C.primary, borderColor: C.primary }]}>
          <Text style={[styles.chipTxt, deptFilter === d && { color: '#fff' }]}>{d === 'all' ? t('الكل', 'All') : d}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );

  const bookCard = (b: any, showApprove = false) => (
    <ItemCard key={`b${b.id}`} icon="📚" image={b.image_url ? resolvePdfUrl(b.image_url) : undefined} title={pick(b, 'Title')}
      lines={[
        [pick(b, 'Author'), pick(b, 'Department')].filter(Boolean).join('  •  '),
        [pick(b, 'ISBN') && `ISBN: ${pick(b, 'ISBN')}`, `📅 تاريخ الإصدار: ${b.PublicationDate || b.PublicationYear || 'غير محدد'}`].filter(Boolean).join('  •  '),
      ]}
      badges={[
        <Badge key="s" text={b.IsApproved ? t('منشور', 'Published') : t('بانتظار الموافقة', 'Pending')} color={b.IsApproved ? C.green : C.gold} />,
        <Badge key="f" text={b.pdf_url ? t('ملف مرفق', 'File') : t('بدون ملف', 'No file')} color={b.pdf_url ? C.blue : C.muted} />,
        <Badge key="d" text={`📥 ${b.DownloadsCount || 0}`} color={C.primary} />,
        b.is_available === false ? <Badge key="u" text={t('⛔ غير متاح', '⛔ Unavailable')} color={C.red} /> : null,
        b.CategoryName ? <Badge key="c" text={`🗂️ ${b.CategoryName}`} color={C.gold} /> : null,
      ]}
      actions={[
        <Btn key="r" small label={t('📖 قراءة', '📖 Read')} color={C.blue} onPress={() => openFile(b.pdf_url, pick(b, 'Title'), b.id)} />,
        showApprove && !b.IsApproved ? <Btn key="a" small label={t('✔ قبول', '✔ Approve')} color={C.green} onPress={() => handleApprove('book', b.id)} /> : null,
        <Btn key="e" small outline label={t('✏️ تعديل', '✏️ Edit')} onPress={() => openBookForm(b)} />,
        <Btn key="x" small outline label={t('🗑️ حذف', '🗑️ Delete')} color={C.red} onPress={() => handleDelete('book', b.id, pick(b, 'Title'))} />,
      ]} />
  );

  const projectCard = (p: any, showApprove = false) => (
    <ItemCard key={`p${p.id}`} icon="🎓" image={p.image_url ? resolvePdfUrl(p.image_url) : undefined} title={pick(p, 'Title')}
      lines={[
        pick(p, 'Department'),
        pick(p, 'Students') && `${t('الطلبة', 'Students')}: ${pick(p, 'Students')}`,
        [pick(p, 'Supervisor') && `${t('المشرف', 'Supervisor')}: ${pick(p, 'Supervisor')}`, pick(p, 'Year') && `${t('السنة', 'Year')}: ${pick(p, 'Year')}`].filter(Boolean).join('  •  '),
      ]}
      badges={[
        <Badge key="s" text={p.IsApproved ? t('منشور', 'Published') : t('بانتظار الموافقة', 'Pending')} color={p.IsApproved ? C.green : C.gold} />,
        <Badge key="f" text={p.pdf_url ? t('ملف مرفق', 'File') : t('بدون ملف', 'No file')} color={p.pdf_url ? C.blue : C.muted} />,
      ]}
      actions={[
        <Btn key="r" small label={t('📖 قراءة', '📖 Read')} color={C.blue} onPress={() => openFile(p.pdf_url, pick(p, 'Title'))} />,
        showApprove && !p.IsApproved ? <Btn key="a" small label={t('✔ قبول', '✔ Approve')} color={C.green} onPress={() => handleApprove('project', p.id)} /> : null,
        <Btn key="e" small outline label={t('✏️ تعديل', '✏️ Edit')} onPress={() => openProjectForm(p)} />,
        <Btn key="x" small outline label={t('🗑️ حذف', '🗑️ Delete')} color={C.red} onPress={() => handleDelete('project', p.id, pick(p, 'Title'))} />,
      ]} />
  );

  const formatDate = (d: any) => { try { return new Date(d).toLocaleDateString(rtl ? 'ar' : 'en-GB'); } catch (e) { return ''; } };

  const renderDashboard = () => (
    <>
      {isAdmin ? (
        <View style={[styles.panel, { marginBottom: 14 }]}>
          <View style={[{ justifyContent: 'space-between', alignItems: 'center', gap: 12 }, row]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.panelTitle, al, { marginBottom: 4 }]}>🔁 {t('كتاب مقابل كتاب (اختياري)', 'Book-for-book rule (optional)')}</Text>
              <Text style={[styles.itemLine, al]}>{t('عند التفعيل لا يستطيع الطالب قراءة أو تنزيل كتاب إلا بعد أن يرفع كتاباً وتوافق عليه الإدارة. الموظفون (مدير/أمين) مستثنون من الشرط.', 'When on, students must contribute an approved book before reading or downloading. Staff accounts are exempt.')}</Text>
            </View>
            <Btn label={requireUpload ? t('مفعّل ✔ إيقاف', 'On ✔ Turn off') : t('متوقف · تفعيل', 'Off · Turn on')} color={requireUpload ? C.green : C.primary} onPress={toggleUploadRule} />
          </View>
        </View>
      ) : null}
      <View style={[styles.statsGrid, row]}>
        <StatCard icon="📚" value={books.length} label={t('إجمالي الكتب', 'Total books')} color={C.primary} onPress={() => goNav('books')} />
        <StatCard icon="🎓" value={projects.length} label={t('مشاريع التخرج', 'Graduation projects')} color={C.blue} onPress={() => goNav('projects')} />
        <StatCard icon="⏳" value={pendingCount} label={t('طلبات معلقة', 'Pending requests')} color={C.gold} onPress={() => goNav('pending')} />
        <StatCard icon="👥" value={studentsCount} label={t('الطلبة المسجلون', 'Registered students')} color={C.blue} onPress={() => goNav('members')} />
        <StatCard icon="📥" value={totalDownloads.toLocaleString()} label={t('إجمالي التنزيلات', 'Total downloads')} color={C.green} onPress={() => goNav('downloads')} />
      </View>

      <View style={[{ gap: 14, alignItems: 'flex-start' }, isWide ? row : { flexDirection: 'column' }]}>
        <View style={[styles.panel, { flex: 1, width: '100%' }]}>
          <Text style={[styles.panelTitle, al]}>{t('الكتب بحسب القسم', 'Books by department')}</Text>
          {booksByDept.length === 0 ? <Empty text={t('لا توجد كتب بعد', 'No books yet')} /> :
            booksByDept.map(([d, n]) => (
              <TouchableOpacity key={d} style={{ marginBottom: 10 }} onPress={() => { setActiveNav('books'); setDeptFilter(d); }}>
                <View style={[{ justifyContent: 'space-between' }, row]}>
                  <Text style={styles.barLabel}>{d}</Text><Text style={styles.barLabel}>{n}</Text>
                </View>
                <View style={styles.barBg}><View style={[styles.barFill, { width: `${(n / (booksByDept[0][1] || 1)) * 100}%` }]} /></View>
              </TouchableOpacity>
            ))}
        </View>

        <View style={[styles.panel, { flex: 1, width: '100%' }]}>
          <View style={[{ justifyContent: 'space-between', alignItems: 'center' }, row]}>
            <Text style={[styles.panelTitle, al]}>{t('أحدث مشاريع التخرج', 'Latest projects')}</Text>
            <Btn small outline label={t('عرض الكل', 'View all')} onPress={() => goNav('projects')} />
          </View>
          {projects.length === 0 ? <Empty text={t('لا توجد مشاريع بعد', 'No projects yet')} /> :
            projects.slice(-4).reverse().map(p => (
              <TouchableOpacity key={p.id} style={[styles.miniRow, row]} onPress={() => openFile(p.pdf_url, pick(p, 'Title'))}>
                <Text style={{ fontSize: 20 }}>🎓</Text>
                <View style={{ flex: 1, marginHorizontal: 10 }}>
                  <Text style={[styles.itemTitle, al]} numberOfLines={1}>{pick(p, 'Title')}</Text>
                  <Text style={[styles.itemLine, al]} numberOfLines={1}>{pick(p, 'Department')}</Text>
                </View>
                <Text style={styles.readLink}>{t('قراءة', 'Read')}</Text>
              </TouchableOpacity>
            ))}
        </View>
      </View>

      <View style={[styles.panel, { marginTop: 14 }]}>
        <View style={[{ justifyContent: 'space-between', alignItems: 'center' }, row]}>
          <Text style={[styles.panelTitle, al]}>{t(`أحدث المسجلين (${newMembersCount} جديد هذا الأسبوع)`, `Newest members (${newMembersCount} this week)`)}</Text>
          <Btn small outline label={t('عرض الكل', 'View all')} onPress={() => goNav('members')} />
        </View>
        {members.length === 0 ? <Empty text={t('لا يوجد أعضاء بعد', 'No members yet')} /> :
          members.slice(0, 5).map(m => (
            <TouchableOpacity key={m.id} style={[styles.miniRow, row]} onPress={() => setMemberModal(m)}>
              <Text style={{ fontSize: 20 }}>{ROLE_ICON[m.role] || '👤'}</Text>
              <View style={{ flex: 1, marginHorizontal: 10 }}>
                <Text style={[styles.itemTitle, al]} numberOfLines={1}>{m.name}</Text>
                <Text style={[styles.itemLine, al]} numberOfLines={1}>{m.email}</Text>
              </View>
              {isNewMember(m) ? <Badge text={t('جديد', 'New')} color={C.green} /> : null}
              <Text style={[styles.readLink, { marginHorizontal: 8 }]}>{t('البطاقة', 'Card')}</Text>
            </TouchableOpacity>
          ))}
      </View>

      <View style={[styles.panel, { marginTop: 14 }]}>
        <View style={[{ justifyContent: 'space-between', alignItems: 'center' }, row]}>
          <Text style={[styles.panelTitle, al]}>{t('أحدث الكتب', 'Latest books')}</Text>
          <Btn small outline label={t('عرض الكل', 'View all')} onPress={() => goNav('books')} />
        </View>
        {books.length === 0 ? <Empty text={t('لا توجد كتب بعد', 'No books yet')} /> :
          books.slice(-4).reverse().map(b => (
            <TouchableOpacity key={b.id} style={[styles.miniRow, row]} onPress={() => openFile(b.pdf_url, pick(b, 'Title'), b.id)}>
              <Text style={{ fontSize: 20 }}>📚</Text>
              <View style={{ flex: 1, marginHorizontal: 10 }}>
                <Text style={[styles.itemTitle, al]} numberOfLines={1}>{pick(b, 'Title')}</Text>
                <Text style={[styles.itemLine, al]} numberOfLines={1}>{pick(b, 'Author')} {pick(b, 'Department') ? `• ${pick(b, 'Department')}` : ''}</Text>
                <Text style={[styles.itemLine, al]} numberOfLines={1}>📅 {b.PublicationDate || b.PublicationYear || 'تاريخ الإصدار غير محدد'}</Text>
              </View>
              <Text style={styles.readLink}>{t('قراءة', 'Read')}</Text>
            </TouchableOpacity>
          ))}
      </View>
    </>
  );

  const renderBooks = () => (
    <>
      <SectionHeader title={`${t('الكتب', 'Books')} (${filteredBooks.length})`} actionLabel={t('+ إضافة كتاب', '+ Add book')} onAction={() => openBookForm()} />
      <DeptChips />
      {filteredBooks.length === 0 ? <Empty text={t('لا توجد كتب مطابقة', 'No matching books')} /> : filteredBooks.map(b => bookCard(b, true))}
    </>
  );

  const renderProjects = () => (
    <>
      <SectionHeader title={`${t('مشاريع التخرج', 'Graduation projects')} (${filteredProjects.length})`} actionLabel={t('+ إضافة مشروع', '+ Add project')} onAction={() => openProjectForm()} />
      <DeptChips />
      {filteredProjects.length === 0 ? <Empty text={t('لا توجد مشاريع مطابقة', 'No matching projects')} /> : filteredProjects.map(p => projectCard(p, true))}
    </>
  );

  const renderPending = () => (
    <>
      <SectionHeader title={`${t('الطلبات المعلقة', 'Pending requests')} (${pendingCount})`} />
      {pendingCount === 0 ? <Empty text={t('لا توجد طلبات بانتظار الموافقة 🎉', 'Nothing pending 🎉')} /> : (
        <>
          {pendingBooks.filter(b => match(b.Title, b.Author)).map(b => bookCard(b, true))}
          {pendingProjects.filter(p => match(p.Title, p.Students)).map(p => projectCard(p, true))}
          <SectionHeader title={t('طلبات المشاركة في الأنشطة والمواهب', 'Activity talent applications')} />
          {pendingActivityRequests.map(r => <ItemCard key={`ar-${r.id}`} icon="🌟" image={r.image_url ? resolvePdfUrl(r.image_url) : undefined} title={`${r.FullName} — ${r.Talent}`} lines={[`النشاط: ${r.ActivityTitle}`, r.Participation, r.Email || '']} badges={[<Badge key="pending" text="بانتظار المراجعة" color={C.gold} />]} actions={[<Btn key="ok" small label={t('قبول', 'Approve')} onPress={() => reviewActivityRequest(r.id, 'Approved')} />, <Btn key="no" small outline label={t('رفض', 'Reject')} color={C.red} onPress={() => reviewActivityRequest(r.id, 'Rejected')} />]} />)}
        </>
      )}
    </>
  );

  const renderActivities = () => (
    <>
      <SectionHeader title={`${t('أنشطة المكتبة', 'Library activities')} (${filteredActivities.length})`} actionLabel={t('+ إضافة نشاط', '+ Add activity')} onAction={() => setActivityModal(true)} />
      {filteredActivities.length === 0 ? <Empty text={t('لا توجد أنشطة', 'No activities')} /> : filteredActivities.map(a => (
        <ItemCard key={a.id} icon="🏛️" image={a.image_url ? resolvePdfUrl(a.image_url) : undefined} title={pick(a, 'Title')} lines={[pick(a, 'Description'), `📅 ${formatDate(a.ActivityDate)}`, pick(a, 'Department') ? `🏛️ ${pick(a, 'Department')}` : '']}
          badges={[]} actions={[<Btn key="x" small outline label={t('🗑️ حذف', '🗑️ Delete')} color={C.red} onPress={() => handleDelete('activity', a.id, pick(a, 'Title'))} />]} />
      ))}
    </>
  );

  const renderDownloads = () => {
    const sorted = [...books].sort((a, b) => (b.DownloadsCount || 0) - (a.DownloadsCount || 0));
    const max = sorted[0]?.DownloadsCount || 1;
    return (
      <>
        <SectionHeader title={t('سجل التنزيلات والقراءة', 'Downloads log')} />
        <View style={styles.panel}>
          {sorted.length === 0 ? <Empty text={t('لا توجد بيانات', 'No data')} /> : sorted.map(b => (
            <View key={b.id} style={{ marginBottom: 12 }}>
              <View style={[{ justifyContent: 'space-between' }, row]}>
                <Text style={[styles.barLabel, { flex: 1 }, al]} numberOfLines={1}>{pick(b, 'Title')}</Text>
                <Text style={styles.barLabel}>{b.DownloadsCount || 0}</Text>
              </View>
              <View style={styles.barBg}><View style={[styles.barFill, { width: `${((b.DownloadsCount || 0) / max) * 100}%`, backgroundColor: C.green }]} /></View>
            </View>
          ))}
        </View>
        <View style={{ height: 14 }} />
        <SectionHeader title={`${t('سجل تنزيلات الطلبة', 'Student download log')} (${filteredDownloads.length})`} />
        <View style={styles.panel}>
          {filteredDownloads.length === 0 ? <Empty text={t('لا توجد تنزيلات مسجلة بعد', 'No downloads yet')} /> : filteredDownloads.map(d => {
            const dt = new Date(d.DownloadedAt);
            const valid = !isNaN(dt.getTime());
            return (
              <View key={d.id} style={[styles.miniRow, row]}>
                <Text style={{ fontSize: 20 }}>📥</Text>
                <View style={{ flex: 1, marginHorizontal: 10 }}>
                  <Text style={[styles.itemTitle, al]} numberOfLines={2}>{d.BookTitle || t('كتاب محذوف', 'Deleted book')}</Text>
                  <Text style={[styles.itemLine, al]}>{t('الطالب', 'Student')}: {d.StudentName || t('غير معروف', 'Unknown')}</Text>
                  <Text style={[styles.itemLine, al]}>{t('البريد', 'Email')}: {d.StudentEmail || '-'}</Text>
                  <Text style={[styles.itemLine, al]}>
                    📅 {valid ? dt.toLocaleDateString(rtl ? 'ar-LY' : 'en-GB') : '-'}   🕒 {valid ? dt.toLocaleTimeString(rtl ? 'ar-LY' : 'en-GB') : '-'}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </>
    );
  };

  const fmtD = (d: any) => (d ? String(d).slice(0, 10) : '-');

  const handleToggleMember = async (m: any) => {
    const yes = await confirmAction(m.name, m.is_active ? t('تعطيل هذا الحساب؟', 'Disable this account?') : t('إعادة تفعيل هذا الحساب؟', 'Re-enable this account?'), t('تأكيد', 'Confirm'), t('رجوع', 'Back'));
    if (!yes) return;
    const { ok, data } = await apiRequest(`/admin/members/${m.id}/active`, 'PUT', { active: !m.is_active });
    if (ok) { notify(t('تم ✅', 'Done ✅'), data.message || ''); fetchAllData(); }
    else notify(t('خطأ ❌', 'Error ❌'), data.error || '');
  };

  const handleScanMember = async (code: string) => {
    const { ok, data } = await apiRequest('/admin/members/scan', 'POST', { code });
    if (ok) setMemberModal({ ...data, qr: code, scanned: true });
    else notify(t('تعذر التعرّف ❌', 'Not recognised ❌'), data.error || '');
  };

  const handleCreateStaff = async () => {
    if (!sEmail.trim() || sPass.length < 8) { notify(t('تنبيه', 'Notice'), t('أدخل بريداً صحيحاً وكلمة مرور (8 أحرف على الأقل)', 'Valid email and 8+ char password required')); return; }
    setSaving(true);
    const { ok, data } = await apiRequest('/admin/users', 'POST', { name: sName, email: sEmail, password: sPass, role: sRole, job_title: sJob, phone: sPhone });
    setSaving(false);
    if (ok) { notify(t('تم ✅', 'Done ✅'), t('تم إنشاء حساب الموظف وتوليد بطاقة QR له', 'Staff account created with its QR card')); setStaffModal(false); setSName(''); setSEmail(''); setSPass(''); setSJob(''); setSPhone(''); fetchAllData(); }
    else notify(t('خطأ ❌', 'Error ❌'), data.error || '');
  };

  const renderMembers = () => {
    const roleLabel: Record<string, string> = { Admin: t('مدير', 'Admin'), Librarian: t('أمين مكتبة', 'Librarian'), Student: t('طالب', 'Student') };
    const roleColor: Record<string, string> = { Admin: C.red, Librarian: C.blue, Student: C.primary };
    const list = members.filter(m => (memberFilter === 'all' || m.role === memberFilter) && match(m.name, m.email));
    const filters: { k: typeof memberFilter; ar: string; en: string }[] = [
      { k: 'all', ar: `الكل (${members.length})`, en: `All (${members.length})` },
      { k: 'Student', ar: `الطلبة (${studentsCount})`, en: `Students (${studentsCount})` },
      { k: 'Librarian', ar: 'الموظفون', en: 'Librarians' },
      { k: 'Admin', ar: 'المدراء', en: 'Admins' },
    ];
    return (
      <>
        <SectionHeader title={`${t('الأعضاء والبطاقات', 'Members & cards')} (${list.length})`} actionLabel={t('📷 مسح بطاقة', '📷 Scan card')} onAction={() => openScanner('member')} />
        {isAdmin ? <View style={[{ marginBottom: 10 }, row]}><Btn outline label={t('+ إنشاء حساب موظف', '+ Create staff account')} onPress={() => setStaffModal(true)} /></View> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={[{ gap: 6 }, row]}>
          {filters.map(f => (
            <PressFx key={f.k} onPress={() => setMemberFilter(f.k)} scaleTo={0.93}
              style={[styles.chip, memberFilter === f.k && { backgroundColor: C.primary, borderColor: C.primary }]}>
              <Text style={[styles.chipTxt, memberFilter === f.k && { color: '#fff' }]}>{rtl ? f.ar : f.en}</Text>
            </PressFx>
          ))}
        </ScrollView>
        {list.length === 0 ? <Empty text={t('لا يوجد أعضاء مطابقون', 'No matching members')} /> : list.map((m, i) => (
          <Still key={`m${m.id}`} delay={Math.min(i, 8) * 50}>
            <ItemCard icon={ROLE_ICON[m.role] || '👤'} title={m.name}
              lines={[
                m.email,
                `${t('تاريخ التسجيل', 'Joined')}: ${fmtD(m.created_at)}   |   ${t('آخر دخول', 'Last login')}: ${fmtD(m.last_login_at)}`,
              ]}
              badges={[
                <Badge key="r" text={roleLabel[m.role] || m.role} color={roleColor[m.role] || C.muted} />,
                isNewMember(m) ? <Badge key="n" text={t('✨ جديد', '✨ New')} color={C.green} /> : null,
                !m.is_active ? <Badge key="x" text={t('معطّل', 'Disabled')} color={C.red} /> : null,
              ]}
              actions={[
                <Btn key="q" small label={t('🪪 البطاقة و QR', '🪪 Card & QR')} color={C.blue} onPress={() => setMemberModal(m)} />,
                isAdmin && m.id !== currentUser?.id ? <Btn key="pw" small outline label={t('🔑 كلمة مرور جديدة', '🔑 Reset password')} onPress={() => setResetTarget(m)} /> : null,
                isAdmin && m.id !== currentUser?.id ? <Btn key="t" small outline color={m.is_active ? C.red : C.green} label={m.is_active ? t('⛔ تعطيل', '⛔ Disable') : t('✔ تفعيل', '✔ Enable')} onPress={() => handleToggleMember(m)} /> : null,
              ]} />
          </Still>
        ))}
      </>
    );
  };

  const openCatForm = (c?: any) => {
    setEditingCatId(c ? c.id : null); setCatName(c ? c.Name : ''); setCatImage(null); setCatCurrentImg(c?.image_url || ''); setCatModal(true);
  };
  const handleSaveCategory = async () => {
    if (!catName.trim()) { notify(t('تنبيه', 'Notice'), t('أدخل اسم القسم', 'Enter category name')); return; }
    setSaving(true);
    try {
      let imageUrl = '';
      if (catImage === 'REMOVE') imageUrl = editingCatId ? 'REMOVE' : '';
      else if (catImage) imageUrl = await uploadPickedFile(catImage);
      const body = { name: catName.trim(), image_url: imageUrl };
      const { ok, data } = editingCatId ? await apiRequest(`/categories/${editingCatId}`, 'PUT', body) : await apiRequest('/categories', 'POST', body);
      if (ok) { notify(t('تم ✅', 'Done ✅'), data.message || ''); setCatModal(false); fetchAllData(); }
      else notify(t('خطأ ❌', 'Error ❌'), data.error || '');
    } catch (e: any) { notify(t('خطأ', 'Error'), e?.message || t('تعذر الاتصال', 'Connection failed')); }
    finally { setSaving(false); }
  };
  const handleDeleteCategory = async (c: any) => {
    const yes = await confirmAction(t('تأكيد الحذف', 'Confirm delete'), t(`حذف القسم "${c.Name}"؟ ستبقى كتبه بدون قسم.`, `Delete "${c.Name}"?`), t('حذف', 'Delete'), t('إلغاء', 'Cancel'));
    if (!yes) return;
    const { ok, data } = await apiRequest(`/categories/${c.id}`, 'DELETE');
    if (ok) { notify(t('تم الحذف', 'Deleted'), data.message || ''); fetchAllData(); } else notify(t('خطأ ❌', 'Error ❌'), data.error || '');
  };
  const renderCategories = () => {
    const list = categories.filter(c => match(c.Name));
    return (
      <>
        <SectionHeader title={`${t('أقسام الكتب', 'Book categories')} (${list.length})`} actionLabel={t('+ إضافة قسم', '+ Add category')} onAction={() => openCatForm()} />
        {list.length === 0 ? <Empty text={t('لا توجد أقسام', 'No categories')} /> : list.map(c => (
          <ItemCard key={`c${c.id}`} icon="🗂️" image={c.image_url ? resolvePdfUrl(c.image_url) : undefined} title={c.Name}
            lines={[`${t('عدد الكتب', 'Books')}: ${c.books_count || 0}`]} badges={[]}
            actions={[
              <Btn key="e" small outline label={t('✏️ تعديل', '✏️ Edit')} onPress={() => openCatForm(c)} />,
              <Btn key="x" small outline label={t('🗑️ حذف', '🗑️ Delete')} color={C.red} onPress={() => handleDeleteCategory(c)} />,
            ]} />
        ))}
      </>
    );
  };

  const content = { categories: renderCategories, dashboard: renderDashboard, books: renderBooks, projects: renderProjects, pending: renderPending, members: renderMembers,
    staff: () => <StaffPanel api={API_BASE_URL} token={AUTH_TOKEN || currentUser?.token || ''} rtl={rtl} meId={currentUser?.id} reloadKey={members.length} onCard={(m: any) => setMemberModal(m)} onCreate={() => setStaffModal(true)} onReset={(m: any) => setResetTarget(m)} onChanged={fetchAllData} />,
    permissions: () => <PermissionsPanel api={API_BASE_URL} token={AUTH_TOKEN || currentUser?.token || ''} rtl={rtl} />,
    activities: renderActivities, downloads: renderDownloads,
    stats: () => <StatsPanel api={API_BASE_URL} token={AUTH_TOKEN || currentUser?.token || ''} rtl={rtl} />,
    audit: () => <AuditPanel api={API_BASE_URL} token={AUTH_TOKEN || currentUser?.token || ''} rtl={rtl} isAdmin={isAdmin} />, guestProfile: renderLibraryProfile }[activeNav]();

  const Sidebar = () => (
    <View style={styles.sidebar}>
      <View style={styles.brand}>
        <View style={styles.brandOrbA} /><View style={styles.brandOrbB} />
        <View style={styles.brandLogo}><Text style={{ fontSize: 28 }}>🏛️</Text></View>
        <Text style={styles.brandTitle}>{t('المكتبة الأكاديمية', 'Academic Library')}</Text>
        <Text style={styles.brandSub}>{t('جامعة الزنتان - ليبيا', 'University of Zintan - Libya')}</Text>
      </View>
      <View style={{ paddingHorizontal: 12, paddingTop: 12, flex: 1 }}>
        {NAV.map((n, i) => (
          <Still key={n.key} delay={i * 45} distance={10}>
            <PressFx onPress={() => goNav(n.key)} scaleTo={0.97} rippleColor="rgba(184,137,58,0.35)"
              style={[styles.navItem, row, activeNav === n.key && styles.navItemActive]}>
              <View style={[styles.navIcon, activeNav === n.key && { backgroundColor: 'rgba(255,255,255,0.2)' }]}><Text style={{ fontSize: 18 }}>{n.icon}</Text></View>
              <Text style={[styles.navTxt, al, { flex: 1 }, activeNav === n.key && { color: '#fff' }]}>{rtl ? n.ar : n.en}</Text>
              {n.count !== undefined && <View style={[styles.navCount, activeNav === n.key && { backgroundColor: '#FFFEFA33' }]}><Text style={[styles.navCountTxt, activeNav === n.key && { color: '#fff' }]}>{n.count}</Text></View>}
            </PressFx>
          </Still>
        ))}
        <View style={{ flex: 1 }} />
        <PressFx onPress={() => openScanner('member')} sparkle style={[styles.navItem, row, { backgroundColor: C.soft, borderWidth: 1, borderColor: C.gold }]}>
          <View style={styles.navIcon}><Text style={{ fontSize: 18 }}>📷</Text></View>
          <Text style={[styles.navTxt, al, { flex: 1 }]}>{t('مسح بطاقة عضو', 'Scan member card')}</Text>
        </PressFx>
        <PressFx onPress={handleLogout} style={[styles.navItem, row, { marginTop: 6, marginBottom: 12 }]} rippleColor="rgba(184,137,58,0.25)">
          <View style={styles.navIcon}><Text style={{ fontSize: 18 }}>🚪</Text></View>
          <Text style={[styles.navTxt, al, { flex: 1, color: C.red }]}>{t('تسجيل الخروج', 'Logout')}</Text>
        </PressFx>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      
      <View style={[{ flex: 1 }, isWide ? row : { flexDirection: 'column' }]}>
        {isWide && Sidebar()}

        <View style={{ flex: 1 }}>
          <View style={[styles.topbar, row]}>
            <View style={[styles.searchBox, row]}>
              <Text>🔍</Text>
              <TextInput style={[styles.searchInput, al]} value={search} placeholderTextColor="#8FA09D"
                placeholder={t('ابحث بالعنوان أو المؤلف أو الطالب...', 'Search title, author, student...')}
                onChangeText={(v) => { setSearch(v); if (v && activeNav === 'dashboard') setActiveNav('books'); }} />
              {!!search && <TouchableOpacity onPress={() => setSearch('')}><Text style={{ color: C.muted }}>✕</Text></TouchableOpacity>}
            </View>
            <PressFx sparkle style={styles.topBtn} onPress={() => openScanner('member')}><Text style={styles.topBtnTxt}>📷{isWide ? ' ' + t('مسح بطاقة', 'Scan') : ''}</Text></PressFx>
            <PressFx style={styles.topBtn} onPress={() => setLang(rtl ? 'en' : 'ar')}><Text style={styles.topBtnTxt}>{rtl ? 'EN' : 'عربي'}</Text></PressFx>
            
            {/* قائمة الحساب والخصوصية */}
            <View>
              <TouchableOpacity style={[styles.userBtn, row]} onPress={() => setMenuVisible(!menuVisible)}>
                <View style={styles.avatar}>{currentUser?.avatar_url ? <Image source={{ uri: resolvePdfUrl(currentUser.avatar_url) }} style={{ width: 34, height: 34, borderRadius: 17 }} /> : <Text style={{ color: '#fff', fontWeight: 'bold' }}>{currentUser?.name?.[0] || 'و'}</Text>}</View>
                {isWide && <Text style={styles.topBtnTxt}>{currentUser?.name || t('الموظف', 'Staff')}</Text>}
              </TouchableOpacity>
              
              {menuVisible && (
                <PopIn style={[styles.dropdown, rtl ? { left: 0 } : { right: 0 }]}>
                  <View style={styles.dropHeader}>
                    <TouchableOpacity onPress={() => pickBookImage('avatar')} style={styles.dropAvatar}>{currentUser?.avatar_url ? <Image source={{ uri: resolvePdfUrl(currentUser.avatar_url) }} style={{ width: 46, height: 46, borderRadius: 23 }} /> : <Text style={{ color: '#fff', fontWeight: '900', fontSize: 20 }}>{currentUser?.name?.[0] || 'و'}</Text>}</TouchableOpacity>
                    <Text style={styles.dropHeaderTitle} numberOfLines={1}>{currentUser?.name || 'مستخدم النظام'}</Text>
                    <Text style={styles.dropHeaderSub} numberOfLines={1}>{currentUser?.email || ''}</Text>
                    <View style={styles.dropRole}><Text style={styles.dropRoleTxt}>{currentUser?.role === 'Admin' ? '👑 مدير النظام' : '📚 أمين مكتبة'}</Text></View>
                  </View>
                  {[
                    { i: '🪪', l: 'بطاقتي ورمز QR', a: () => setQrModal(true) },
                    { i: '📷', l: 'مسح بطاقة عضو', a: () => openScanner('member') },
                    { i: '🖼️', l: 'تغيير الصورة الشخصية', a: () => pickBookImage('avatar') },
                    { i: '⚙️', l: 'إعدادات الحساب والخصوصية', a: () => setProfileVisible(true) },
                    { i: '🔑', l: 'تغيير كلمة المرور', a: () => setPasswordModal(true) },
                    { i: '🏛️', l: 'صفحة التعريف بالمكتبة', a: () => router.push('/about') },
                    { i: '🔄', l: 'تحديث البيانات', a: () => fetchAllData() },
                  ].map((it, idx) => (
                    <PressFx key={idx} style={styles.dropItem} scaleTo={0.97} onPress={() => { setMenuVisible(false); it.a(); }}>
                      <View style={[{ alignItems: 'center', gap: 10 }, row]}>
                        <View style={styles.dropIcon}><Text style={{ fontSize: 16 }}>{it.i}</Text></View>
                        <Text style={[styles.dropTxt, al, { flex: 1 }]}>{it.l}</Text>
                      </View>
                    </PressFx>
                  ))}
                  <PressFx style={[styles.dropItem, { borderBottomWidth: 0, backgroundColor: '#F5EBD6' }]} rippleColor="rgba(184,137,58,0.25)" onPress={handleLogout}>
                    <View style={[{ alignItems: 'center', gap: 10 }, row]}>
                      <View style={[styles.dropIcon, { backgroundColor: '#fff' }]}><Text style={{ fontSize: 16 }}>🚪</Text></View>
                      <Text style={[styles.dropTxt, al, { color: C.red, flex: 1 }]}>تسجيل الخروج</Text>
                    </View>
                  </PressFx>
                </PopIn>
              )}
            </View>
          </View>

          {!isWide && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.mobileNav} contentContainerStyle={[{ gap: 8, paddingHorizontal: 12, alignItems: 'center' }, row]}>
              {NAV.map(n => (
                <PressFx key={n.key} scaleTo={0.93} style={[styles.chip, activeNav === n.key && { backgroundColor: C.primary, borderColor: C.primary }]} onPress={() => goNav(n.key)}>
                  <Text style={[styles.chipTxt, activeNav === n.key && { color: '#fff' }]}>{n.icon} {rtl ? n.ar : n.en}{n.count !== undefined ? ` (${n.count})` : ''}</Text>
                </PressFx>
              ))}
            </ScrollView>
          )}

          {loading ? (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={C.primary} /></View>
          ) : (
            <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchAllData(); }} />}>
              <FadeUp key={activeNav} style={{ width: '100%', maxWidth: 1100, alignSelf: 'center' }}>{content}</FadeUp>
            </ScrollView>
          )}
        </View>
      </View>

      {/* نافذة قراءة الملف (ويب) */}
      <Modal visible={viewer !== null} animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={{ flex: 1, backgroundColor: '#222' }}>
          <View style={[styles.viewerBar, row]}>
            <Text style={styles.viewerTitle} numberOfLines={1}>{viewer?.title}</Text>
            <Btn small label={t('↗ فتح في تبويب', '↗ Open in tab')} color={C.blue} onPress={() => viewer && Linking.openURL(viewer.url)} />
            <Btn small label={t('✕ إغلاق', '✕ Close')} color={C.red} onPress={() => setViewer(null)} />
          </View>
          {viewer && Platform.OS === 'web' && (React.createElement as any)('iframe', { src: viewer.url, style: { flex: 1, width: '100%', height: '100%', border: 0, backgroundColor: '#fff' } })}
        </View>
      </Modal>

      {/* نموذج الكتاب */}
      <Modal visible={bookModal} transparent animationType="fade" onRequestClose={() => setBookModal(false)}>
        <View style={styles.overlay}><PopIn style={styles.modalBox}>
          <CloseX onPress={() => setBookModal(false)} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={[styles.modalTitle, al]}>{editingBookId ? t('✏️ تعديل كتاب', '✏️ Edit book') : t('📚 إضافة كتاب جديد', '📚 Add new book')}</Text>
            <Field rtl={rtl} label={t('عنوان الكتاب *', 'Title *')} value={bookTitle} onChangeText={setBookTitle} />
            <Field rtl={rtl} label={t('المؤلف', 'Author')} value={bookAuthor} onChangeText={setBookAuthor} />
            <Text style={[styles.label, al]}>{t('سنة النشر *', 'Publication year *')}</Text>
            <View style={{ maxHeight: 120, marginBottom: 10 }}><ScrollView nestedScrollEnabled contentContainerStyle={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>{Array.from({ length: new Date().getFullYear() - 1950 + 1 }, (_, i) => String(new Date().getFullYear() - i)).map(y => <TouchableOpacity key={y} onPress={() => setBookIssueDate(y + '-01-01')} style={[styles.chip, bookIssueDate.slice(0,4) === y && { backgroundColor: C.primary, borderColor: C.primary }]}><Text style={[styles.chipTxt, bookIssueDate.slice(0,4) === y && { color: '#fff' }]}>{y}</Text></TouchableOpacity>)}</ScrollView></View>
            <Text style={[styles.label, al]}>{t('ISBN / الباركود', 'ISBN / Barcode')}</Text>
            <View style={[{ gap: 8, marginBottom: 10 }, row]}>
              <TextInput style={[styles.input, al, { flex: 1 }]} value={bookIsbn} onChangeText={setBookIsbn} placeholderTextColor="#8FA09D" placeholder="أدخل الباركود أو امسحه بالكاميرا" />
              <Btn label={t('📷 مسح', '📷 Scan')} onPress={() => openScanner('isbn')} />
            </View>
            
            <Text style={[styles.label, al]}>{t('أقسام المكتبة', 'Library sections')}</Text>
            <View style={[{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }, row]}>
              {[{ id: null, Name: t('بدون قسم', 'None') }, ...categories].map((c: any) => (
                <TouchableOpacity key={c.id ?? 'none'} style={[styles.chip, bookCat === c.id && { backgroundColor: C.primary, borderColor: C.primary }]} onPress={() => setBookCat(c.id)}>
                  <Text style={[styles.chipTxt, bookCat === c.id && { color: '#fff' }]}>{c.Name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={[{ gap: 8, alignItems: 'center', marginBottom: 6 }, row]}>
              <Text style={[styles.label, al, { flex: 1, marginBottom: 0 }]}>{bookAvail ? t('✅ الكتاب متاح للطلبة', 'Available') : t('⛔ الكتاب غير متاح', 'Unavailable')}</Text>
              <Btn small outline={bookAvail} color={bookAvail ? C.primary : C.red} label={bookAvail ? t('جعله غير متاح', 'Mark unavailable') : t('جعله متاحاً', 'Mark available')} onPress={() => setBookAvail(!bookAvail)} />
            </View>
            {!bookAvail ? <Field rtl={rtl} label={t('ملاحظة تظهر للطالب (مثال: معار حتى الأسبوع القادم)', 'Note shown to students')} value={bookNote} onChangeText={setBookNote} /> : null}
            <TouchableOpacity style={styles.filePicker} onPress={() => pickDocument('book')}>
              <Text style={styles.filePickerTxt}>{bookFile ? `📄 ${bookFile.name}` : t('📁 اختر ملف الكتاب (PDF)', '📁 Choose book file (PDF)')}</Text>
            </TouchableOpacity>

            {/* خيار إضافة صورة الغلاف اختيارياً */}
            <TouchableOpacity style={[styles.filePicker, { borderColor: C.gold, marginTop: 8 }]} onPress={() => pickBookImage('book')}>
              <Text style={[styles.filePickerTxt, { color: C.primary }]}>
                {bookImage ? `🖼️ تم اختيار الغلاف: ${bookImage.fileName || 'صورة مضافة'}` : t('🖼️ إرفاق صورة غلاف الكتاب (اختياري)', '🖼️ Attach book cover image (Optional)')}
              </Text>
            </TouchableOpacity>

            {editingBookId && !bookFile && <Text style={[styles.hint, al]}>{t('اترك الملف فارغاً للإبقاء على الملف الحالي', 'Leave empty to keep current file')}</Text>}
            <View style={[{ gap: 8, marginTop: 14 }, row]}>
              <View style={{ flex: 1 }}><Btn label={saving ? '...' : t('حفظ ونشر', 'Save & publish')} onPress={saving ? undefined : handleSaveBook} /></View>
              <View style={{ flex: 1 }}><Btn outline label={t('إلغاء', 'Cancel')} color={C.muted} onPress={() => setBookModal(false)} /></View>
            </View>
          </ScrollView>
        </PopIn></View>
      </Modal>

      {/* نموذج المشروع */}
      <Modal visible={projectModal} transparent animationType="fade" onRequestClose={() => setProjectModal(false)}>
        <View style={styles.overlay}><PopIn style={styles.modalBox}>
          <CloseX onPress={() => setProjectModal(false)} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={[styles.modalTitle, al]}>{editingProjectId ? t('✏️ تعديل مشروع تخرج', '✏️ Edit project') : t('🎓 إضافة مشروع تخرج', '🎓 Add project')}</Text>
            <Field rtl={rtl} label={t('عنوان المشروع *', 'Project title *')} value={projTitle} onChangeText={setProjTitle} />
            <Field rtl={rtl} label={t('أسماء الطلبة', 'Students')} value={projStudents} onChangeText={setProjStudents} />
            <Field rtl={rtl} label={t('الأستاذ المشرف', 'Supervisor')} value={projSupervisor} onChangeText={setProjSupervisor} />
            <Text style={[styles.label, al]}>{t('سنة المشروع *', 'Project year *')}</Text>
            <View style={{ maxHeight: 120, marginBottom: 10 }}><ScrollView nestedScrollEnabled contentContainerStyle={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6 }}>{Array.from({ length: new Date().getFullYear() - 1950 + 1 }, (_, i) => String(new Date().getFullYear() - i)).map(y => <TouchableOpacity key={y} onPress={() => setProjYear(y)} style={[styles.chip, projYear === y && { backgroundColor: C.primary, borderColor: C.primary }]}><Text style={[styles.chipTxt, projYear === y && { color: '#fff' }]}>{y}</Text></TouchableOpacity>)}</ScrollView></View>
            <Text style={[styles.label, al]}>{t('قسم المكتبة', 'Library section')}</Text>
            <View style={[{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }, row]}>
              {DEPARTMENTS.map(d => (
                <TouchableOpacity key={d} style={[styles.chip, projDept === d && { backgroundColor: C.primary, borderColor: C.primary }]} onPress={() => setProjDept(d)}>
                  <Text style={[styles.chipTxt, projDept === d && { color: '#fff' }]}>{d}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={styles.filePicker} onPress={() => pickDocument('project')}>
              <Text style={styles.filePickerTxt}>{projFile ? `📄 ${projFile.name}` : t('📁 اختر ملف المشروع (PDF)', '📁 Choose project file (PDF)')}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.filePicker, { borderColor: C.gold, marginTop: 8 }]} onPress={() => pickBookImage('project')}>
              <Text style={[styles.filePickerTxt, { color: C.primary }]}>
                {projImage ? `🖼️ تم اختيار الصورة: ${projImage.fileName || 'صورة مضافة'}` : t('🖼️ إرفاق صورة للمشروع (اختياري)', '🖼️ Attach project image (Optional)')}
              </Text>
            </TouchableOpacity>
            {editingProjectId && !projFile && <Text style={[styles.hint, al]}>{t('اترك الملف فارغاً للإبقاء على الملف الحالي', 'Leave empty to keep current file')}</Text>}
            <View style={[{ gap: 8, marginTop: 14 }, row]}>
              <View style={{ flex: 1 }}><Btn label={saving ? '...' : t('حفظ ونشر', 'Save & publish')} onPress={saving ? undefined : handleSaveProject} /></View>
              <View style={{ flex: 1 }}><Btn outline label={t('إلغاء', 'Cancel')} color={C.muted} onPress={() => setProjectModal(false)} /></View>
            </View>
          </ScrollView>
        </PopIn></View>
      </Modal>

      {/* نموذج القسم */}
      <Modal visible={catModal} transparent animationType="fade" onRequestClose={() => setCatModal(false)}>
        <View style={styles.overlay}><PopIn style={[styles.modalBox, { maxWidth: 420 }]}>
          <CloseX onPress={() => setCatModal(false)} />
          <Text style={[styles.modalTitle, al]}>{editingCatId ? t('✏️ تعديل قسم', '✏️ Edit category') : t('🗂️ إضافة قسم', '🗂️ Add category')}</Text>
          <Field rtl={rtl} label={t('اسم القسم *', 'Name *')} value={catName} onChangeText={setCatName} />
          {catCurrentImg && !catImage ? <Image source={{ uri: resolvePdfUrl(catCurrentImg) }} style={{ width: 120, height: 80, borderRadius: 10, alignSelf: 'center', marginBottom: 8 }} /> : null}
          <TouchableOpacity style={[styles.filePicker, { borderColor: C.gold }]} onPress={() => pickBookImage('category')}>
            <Text style={[styles.filePickerTxt, { color: C.primary }]}>{catImage && catImage !== 'REMOVE' ? t('🖼️ تم اختيار صورة القسم', '🖼️ Image selected') : t('🖼️ إرفاق صورة للقسم (اختياري)', '🖼️ Attach image (optional)')}</Text>
          </TouchableOpacity>
          {editingCatId && catCurrentImg ? <View style={{ marginTop: 6 }}><Btn small outline color={C.red} label={catImage === 'REMOVE' ? t('✔ ستُحذف الصورة', 'Image will be removed') : t('🗑️ حذف الصورة الحالية', 'Remove current image')} onPress={() => setCatImage(catImage === 'REMOVE' ? null : 'REMOVE')} /></View> : null}
          <View style={[{ gap: 8, marginTop: 14 }, row]}>
            <View style={{ flex: 1 }}><Btn label={saving ? '...' : t('حفظ', 'Save')} onPress={saving ? undefined : handleSaveCategory} /></View>
            <View style={{ flex: 1 }}><Btn outline label={t('إلغاء', 'Cancel')} color={C.muted} onPress={() => setCatModal(false)} /></View>
          </View>
        </PopIn></View>
      </Modal>

      {/* نموذج النشاط */}
      <Modal visible={activityModal} transparent animationType="fade" onRequestClose={() => setActivityModal(false)}>
        <View style={styles.overlay}><PopIn style={styles.modalBox}>
          <CloseX onPress={() => setActivityModal(false)} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={[styles.modalTitle, al]}>{t('🏛️ إضافة نشاط جديد', '🏛️ Add activity')}</Text>
            <Field rtl={rtl} label={t('عنوان النشاط *', 'Title *')} value={actTitle} onChangeText={setActTitle} />
            <Field rtl={rtl} label={t('وصف النشاط', 'Description')} value={actDesc} onChangeText={setActDesc} multiline />
            <Text style={[styles.label, al]}>{t('تاريخ النشاط (سنة-شهر-يوم)', 'Date (YYYY-MM-DD)')}</Text>
            <View style={[{ gap: 8, marginBottom: 10 }, row]}>
              <TextInput style={[styles.input, al, { flex: 1 }]} value={actDate} onChangeText={setActDate} placeholder="2026-11-30" placeholderTextColor="#8FA09D" autoCapitalize="none" />
              <Btn outline label={t('اليوم', 'Today')} onPress={() => setActDate(todayStr())} />
            </View>
            <Text style={[styles.label, al]}>{t('القسم المرتبط بالنشاط', 'Related department')}</Text>
            <View style={[{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }, row]}>
              {['', ...DEPARTMENTS].map(d => (
                <TouchableOpacity key={d || 'general'} style={[styles.chip, actDept === d && { backgroundColor: C.primary, borderColor: C.primary }]} onPress={() => setActDept(d)}>
                  <Text style={[styles.chipTxt, actDept === d && { color: '#fff' }]}>{d || t('نشاط عام', 'General')}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={[styles.filePicker, { borderColor: C.gold }]} onPress={() => pickBookImage('activity')}>
              <Text style={[styles.filePickerTxt, { color: C.primary }]}>{actImage ? t('🖼️ تم اختيار صورة النشاط', '🖼️ Image selected') : t('🖼️ إرفاق صورة للنشاط', '🖼️ Attach activity image')}</Text>
            </TouchableOpacity>
            <View style={[{ gap: 8, marginTop: 14 }, row]}>
              <View style={{ flex: 1 }}><Btn label={saving ? '...' : t('نشر', 'Publish')} onPress={saving ? undefined : handleAddActivity} /></View>
              <View style={{ flex: 1 }}><Btn outline label={t('إلغاء', 'Cancel')} color={C.muted} onPress={() => setActivityModal(false)} /></View>
            </View>
          </ScrollView>
        </PopIn></View>
      </Modal>

      {/* الملف الشخصي / الحساب والخصوصية */}
      <Modal visible={profileVisible} transparent animationType="fade" onRequestClose={() => setProfileVisible(false)}>
        <View style={styles.overlay}><PopIn style={[styles.modalBox, { maxWidth: 400 }]}>
          <CloseX onPress={() => setProfileVisible(false)} />
          <Text style={[styles.modalTitle, al]}>⚙️ إعدادات الحساب والخصوصية</Text>
          <View style={styles.accountBox}>
            <Text style={[styles.itemLine, al, { fontSize: 15, fontWeight: 'bold' }]}>اسم الموظف: {currentUser?.name || 'غير متوفر'}</Text>
            <Text style={[styles.itemLine, al, { fontSize: 15, marginTop: 6 }]}>البريد الإلكتروني: {currentUser?.email || 'staff@zentan.edu.ly'}</Text>
            <Text style={[styles.itemLine, al, { fontSize: 15, marginTop: 6 }]}>الصلاحية والنظام: {({ Admin: 'مدير النظام', Librarian: 'أمين مكتبة' } as any)[currentUser?.role] || currentUser?.role || 'موظف'}</Text>
          </View>
          <View style={{ marginTop: 15, width: '100%' }}>
            <Btn label="إغلاق" onPress={() => setProfileVisible(false)} />
          </View>
        </PopIn></View>
      </Modal>

      <ResetPasswordModal target={resetTarget} rtl={rtl} onClose={() => setResetTarget(null)} />

      {/* تغيير كلمة المرور: كود يصل إلى البريد */}
      <Modal visible={passwordModal} transparent animationType="fade" onRequestClose={closePasswordModal}>
        <View style={styles.overlay}><PopIn style={[styles.modalBox, { maxWidth: 400 }]}>
          <CloseX onPress={closePasswordModal} />
          <Text style={[styles.modalTitle, al]}>🔑 {t('تغيير كلمة المرور', 'Change password')}</Text>
          {pwStep === 1 ? (
            <>
              <Text style={[styles.itemLine, al, { marginBottom: 10 }]}>{t('للحماية، سنرسل كود تحقق من 6 أرقام إلى بريدك الإلكتروني.', 'For your security, we will email you a 6-digit code.')}</Text>
              <View style={{ marginTop: 6 }}><Btn label={pwBusy ? '...' : t('إرسال الكود ←', 'Send code →')} onPress={pwBusy ? undefined : verifyCurrentPassword} /></View>
            </>
          ) : (
            <>
              <View style={[styles.scanBanner, { backgroundColor: C.green + '22', borderColor: C.green }]}>
                <Text style={{ fontWeight: 'bold', color: C.green, textAlign: 'center' }}>{t('✔ أُرسل الكود إلى بريدك', '✔ Code sent to your email')}</Text>
              </View>
              <Field rtl={rtl} label={t('كود التحقق', 'Verification code')} value={oldPass} onChangeText={setOldPass} keyboardType="numeric" />
              <Field rtl={rtl} label={t('كلمة المرور الجديدة (8 أحرف على الأقل)', 'New password (8+ chars)')} value={newPass} onChangeText={setNewPass} secureTextEntry />
              <Field rtl={rtl} label={t('تأكيد كلمة المرور الجديدة', 'Confirm new password')} value={confPass} onChangeText={setConfPass} secureTextEntry />
              {confPass.length > 0 && confPass !== newPass ? <Text style={[styles.hint, al, { color: C.red }]}>{t('غير مطابقة للكلمة الجديدة', 'Does not match')}</Text> : null}
              <View style={[{ gap: 8, marginTop: 10 }, row]}>
                <View style={{ flex: 1 }}><Btn label={pwBusy ? '...' : t('حفظ التغيير', 'Save')} onPress={pwBusy ? undefined : handleChangePassword} /></View>
                <View style={{ flex: 1 }}><Btn outline label={t('رجوع', 'Back')} color={C.muted} onPress={() => { setPwStep(1); setNewPass(''); setConfPass(''); }} /></View>
              </View>
            </>
          )}
        </PopIn></View>
      </Modal>

      {/* بطاقة الموظف الشخصية مع رمز QR حقيقي */}
      <Modal visible={qrModal} transparent animationType="fade" onRequestClose={() => setQrModal(false)}>
        <View style={styles.overlay}><PopIn style={[styles.modalBox, { maxWidth: 380 }]}>
          <CloseX onPress={() => setQrModal(false)} />
          <ScrollView showsVerticalScrollIndicator={false}>
            <MemberCard member={{ id: currentUser?.id, name: currentUser?.name, email: currentUser?.email, role: currentUser?.role || 'Librarian', qr: myQr }} />
            <View style={{ marginTop: 14 }}><Btn label="إغلاق" onPress={() => setQrModal(false)} /></View>
          </ScrollView>
        </PopIn></View>
      </Modal>

      {/* ماسح الباركود / بطاقات الأعضاء */}
      <Modal visible={scannerVisible} animationType="slide" onRequestClose={() => setScannerVisible(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: '#000' }}>
          <CameraView
            onBarcodeScanned={({ data }: { data: string }) => {
              if (scanLock.current) return;
              scanLock.current = true;
              setScannerVisible(false);
              if (scanMode === 'isbn') setBookIsbn(data); else handleScanMember(data);
            }}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'ean13', 'ean8', 'code128', 'upc_a'] }}
            style={StyleSheet.absoluteFill} />
          <CloseX onPress={() => setScannerVisible(false)} top={44} />
          <View pointerEvents="none" style={styles.scanFrameWrap}>
            <View style={styles.scanFrame}>
              <View style={[styles.corner, { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4 }]} />
              <View style={[styles.corner, { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4 }]} />
              <View style={[styles.corner, { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4 }]} />
              <View style={[styles.corner, { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4 }]} />
            </View>
          </View>
          <View style={{ position: 'absolute', bottom: 40, width: '80%', alignItems: 'center', gap: 14 }}>
            <Text style={styles.scannerText}>{scanMode === 'member' ? t('وجّه الكاميرا نحو رمز QR في بطاقة الطالب أو الموظف', 'Point the camera at a member QR card') : t('وجّه الكاميرا نحو باركود الكتاب أو الـ ISBN', 'Point camera at barcode')}</Text>
            <View style={{ width: '100%' }}><Btn label={t('إلغاء المسح', 'Cancel')} color={C.red} onPress={() => setScannerVisible(false)} /></View>
          </View>
        </View>
      </Modal>

      {/* بطاقة عضو (من القائمة أو بعد المسح) */}
      <Modal visible={memberModal !== null} transparent animationType="fade" onRequestClose={() => setMemberModal(null)}>
        <View style={styles.overlay}><PopIn style={[styles.modalBox, { maxWidth: 380 }]}>
          <CloseX onPress={() => setMemberModal(null)} />
          {memberModal ? (
            <ScrollView showsVerticalScrollIndicator={false}>
              {memberModal.scanned ? (
                <View style={[styles.scanBanner, { backgroundColor: memberModal.is_active ? C.green + '22' : C.red + '22', borderColor: memberModal.is_active ? C.green : C.red }]}>
                  <Text style={{ fontWeight: 'bold', color: memberModal.is_active ? C.green : C.red, textAlign: 'center' }}>
                    {memberModal.is_active ? t('✔ تم التعرّف على العضو - الحساب فعّال', '✔ Member verified - active') : t('⛔ الحساب معطّل', '⛔ Account disabled')}
                  </Text>
                </View>
              ) : null}
              <MemberCard member={memberModal} />
              <View style={{ marginTop: 14 }}><Btn label={t('إغلاق', 'Close')} onPress={() => setMemberModal(null)} /></View>
            </ScrollView>
          ) : null}
        </PopIn></View>
      </Modal>

      {/* إنشاء حساب موظف (للمدير فقط) */}
      <Modal visible={staffModal} transparent animationType="fade" onRequestClose={() => setStaffModal(false)}>
        <View style={styles.overlay}><PopIn style={[styles.modalBox, { maxWidth: 420 }]}>
          <CloseX onPress={() => setStaffModal(false)} />
          <Text style={[styles.modalTitle, al]}>{t('👤 إنشاء حساب موظف', '👤 Create staff account')}</Text>
          <Field rtl={rtl} label={t('الاسم', 'Name')} value={sName} onChangeText={setSName} />
            <Field rtl={rtl} label={t('المسمى الوظيفي (اختياري)', 'Job title (optional)')} value={sJob} onChangeText={setSJob} />
            <Field rtl={rtl} label={t('رقم الهاتف (اختياري)', 'Phone (optional)')} value={sPhone} onChangeText={setSPhone} keyboardType="phone-pad" />
          <Field rtl={rtl} label={t('البريد الإلكتروني *', 'Email *')} value={sEmail} onChangeText={setSEmail} keyboardType="email-address" />
          <Field rtl={rtl} label={t('كلمة المرور (8 أحرف على الأقل) *', 'Password (8+ chars) *')} value={sPass} onChangeText={setSPass} secureTextEntry />
          <Text style={[styles.label, al]}>{t('الصلاحية', 'Role')}</Text>
          <View style={[{ gap: 8, marginBottom: 12 }, row]}>
            {(['Librarian', 'Admin'] as const).map(r => (
              <PressFx key={r} onPress={() => setSRole(r)} scaleTo={0.94} style={[styles.chip, { flex: 1, alignItems: 'center' }, sRole === r && { backgroundColor: C.primary, borderColor: C.primary }]}>
                <Text style={[styles.chipTxt, sRole === r && { color: '#fff' }]}>{r === 'Librarian' ? t('📚 أمين مكتبة', '📚 Librarian') : t('👑 مدير', '👑 Admin')}</Text>
              </PressFx>
            ))}
          </View>
          <View style={[{ gap: 8 }, row]}>
            <View style={{ flex: 1 }}><Btn label={saving ? '...' : t('إنشاء الحساب', 'Create')} onPress={saving ? undefined : handleCreateStaff} /></View>
            <View style={{ flex: 1 }}><Btn outline label={t('إلغاء', 'Cancel')} color={C.muted} onPress={() => setStaffModal(false)} /></View>
          </View>
        </PopIn></View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.bg },
  sidebar: { width: 260, backgroundColor: C.card, borderColor: C.border, borderLeftWidth: 1, borderRightWidth: 1 },
  brand: { alignItems: 'center', paddingVertical: 22, backgroundColor: '#B8893A', overflow: 'hidden' },
  brandOrbA: { position: 'absolute', width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(61,122,118,0.20)', top: -70, right: -40 },
  brandOrbB: { position: 'absolute', width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(255,255,255,0.07)', bottom: -40, left: -25 },
  brandLogo: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#F5EBD6', borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  brandTitle: { fontSize: 17, fontWeight: '900', color: '#FFFEFA' },
  brandSub: { fontSize: 12, color: '#F1E4C8', marginTop: 2 },
  navItem: { alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, marginBottom: 4 },
  navIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  navItemActive: { backgroundColor: C.primary },
  navTxt: { fontSize: 15, fontWeight: 'bold', color: C.dark },
  navCount: { backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  navCountTxt: { fontSize: 13, fontWeight: 'bold', color: C.primary },

  topbar: { alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border, zIndex: 50 },
  searchBox: { flex: 1, alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: C.border },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 15, color: C.dark },
  topBtn: { backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: C.border },
  topBtnTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark },
  userBtn: { alignItems: 'center', gap: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  
  dropdown: { position: 'absolute', top: 52, width: 250, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, zIndex: 999, elevation: 20, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, overflow: 'hidden' },
  dropHeader: { padding: 14, backgroundColor: '#B8893A', alignItems: 'center' },
  dropAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: C.primary, borderWidth: 2, borderColor: C.gold, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  dropRole: { marginTop: 8, backgroundColor: 'rgba(61,122,118,0.25)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  dropRoleTxt: { color: '#F1E4C8', fontSize: 12, fontWeight: 'bold' },
  dropIcon: { width: 28, height: 28, borderRadius: 9, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  dropHeaderTitle: { fontSize: 16, fontWeight: '900', color: '#fff' },
  dropHeaderSub: { fontSize: 12, color: '#F1E4C8', marginTop: 2 },
  dropItem: { paddingVertical: 11, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: C.soft },
  dropTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark },
  
  mobileNav: { flexGrow: 0, paddingVertical: 10, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border },

  body: { padding: 16, paddingBottom: 60 },
  statsGrid: { flexWrap: 'wrap', gap: 12, marginBottom: 14 },
  statCard: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 6, elevation: 2 },
  statIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statNum: { fontSize: 28, fontWeight: '900', color: C.dark },
  statLabel: { fontSize: 14, fontWeight: 'bold', color: C.muted, marginTop: 2, textAlign: 'center' },

  panel: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border },
  panelTitle: { fontSize: 17, fontWeight: 'bold', color: C.dark, marginBottom: 12, flex: 1 },
  barLabel: { fontSize: 14, fontWeight: 'bold', color: C.dark, marginBottom: 4 },
  barBg: { height: 8, borderRadius: 4, backgroundColor: C.soft, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: C.primary },
  miniRow: { alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.soft },
  readLink: { color: C.blue, fontWeight: 'bold', fontSize: 14 },

  sectionHeader: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 10 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: C.dark, flex: 1 },
  itemCard: { backgroundColor: C.card, borderRadius: 16, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: C.border, alignItems: 'flex-start' },
  itemThumb: { width: 60, height: 76, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.soft },
  itemIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontSize: 16, fontWeight: 'bold', color: C.dark },
  itemLine: { fontSize: 14, color: C.muted, marginTop: 3 },
  empty: { alignItems: 'center', paddingVertical: 30, gap: 8 },
  emptyTxt: { color: C.muted, fontSize: 15, fontWeight: 'bold' },

  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  badgeTxt: { fontSize: 12, fontWeight: 'bold' },
  btn: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 8 },
  btnTxt: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  chipTxt: { fontSize: 13, fontWeight: 'bold', color: C.dark },

  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center', padding: 14 },
  modalBox: { width: '100%', maxWidth: 520, maxHeight: '92%', backgroundColor: C.card, borderRadius: 20, padding: 18 },
  modalTitle: { fontSize: 19, fontWeight: '900', color: C.dark, marginBottom: 14, paddingHorizontal: 40 },
  label: { fontSize: 14, fontWeight: 'bold', color: C.dark, marginBottom: 5 },
  input: { backgroundColor: C.soft, borderRadius: 10, padding: 10, fontSize: 15, color: C.dark, borderWidth: 1, borderColor: C.border },
  filePicker: { backgroundColor: C.soft, borderRadius: 12, padding: 14, alignItems: 'center', borderWidth: 1.5, borderColor: C.border, borderStyle: 'dashed' },
  filePickerTxt: { fontSize: 14, fontWeight: 'bold', color: C.dark },
  hint: { fontSize: 13, color: C.muted, marginTop: 6 },
  
  accountBox: { backgroundColor: C.soft, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.border, width: '100%' },
  qrContainerBox: { alignItems: 'center', backgroundColor: C.soft, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: C.border, width: '100%', marginVertical: 6 },
  qrAvatarBox: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFF', borderWidth: 1, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  qrMockCode: { padding: 10, backgroundColor: '#FFF', borderRadius: 8, marginTop: 10, alignItems: 'center', borderWidth: 1, borderColor: C.border },
  qrBadgeRole: { backgroundColor: C.primary + '22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginTop: 10 },

  viewerBar: { alignItems: 'center', gap: 10, padding: 10, backgroundColor: '#111' },
  viewerTitle: { flex: 1, color: '#fff', fontWeight: 'bold', fontSize: 16 },
  scanFrameWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  scanFrame: { width: 250, height: 250 },
  corner: { position: 'absolute', width: 40, height: 40, borderColor: '#C9A961', borderRadius: 6 },
  scanBanner: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 12 },
  scannerText: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.6)', padding: 10, borderRadius: 8, textAlign: 'center', fontSize: 15, fontWeight: 'bold' },
});
