import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet, View, ScrollView, Platform, ActivityIndicator, Animated, Easing, Image, Pressable, Linking, StyleProp, ViewStyle, Text as NativeText, useWindowDimensions,
} from 'react-native';
import { Text } from './gold-ui';
import { SERVER_URL } from './server';

/* ===== مكوّنات صغيرة خاصة بهذا الملف ===== */
const ND = Platform.OS !== 'web';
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
const resolvePdfUrl = (url: string) => {
  if (!url) return '';
  const value = String(url).trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(value)) return value;
  const filePath = value.replace(/^\/?uploads\//i, '').replace(/^\/+/, '');
  return filePath ? `${SERVER_URL}/uploads/${filePath}` : '';
};

export const SEM_ICONS: Record<string, string> = {
  graduationCap: '🎓', folder: '📚', chart: '📊', user: '👤', calendar: '📅', search: '🔍', clock: '⏳', globe: '🌐',
  card: '🪪', gallery: '🗂️', checklist: '🛠️', notes: '📥', location: '📍', email: '✉️', check: '✔️', chat: '💬', camera: '📷',
};
export function GoldIcon(props: any) {
  const { name, size = 24 } = props;
  const glyph = SEM_ICONS[name] || name;
  return <NativeText style={{ fontSize: Math.round(size * 0.85), textAlign: 'center' }}>{glyph}</NativeText>;
}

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
export function QRCode({ value, size = 200, color = '#B18A4B', background = '#FCF9F3', quiet = 2 }: QRProps) {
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



const MC_ROLE_AR: Record<string, string> = { Admin: 'مدير النظام', Librarian: 'أمين المكتبة', Student: 'طالب' };

type Member = { id?: number; name?: string; email?: string; role?: string; qr?: string; avatar_url?: string | null };

/** بطاقة عضوية رقمية أنيقة (طالب / موظف / مدير) مع رمز QR حقيقي قابل للمسح */
export function MemberCard({ member, avatarUrl, qrSize = 190 }: { member: Member; avatarUrl?: string | null; qrSize?: number }) {
  const role = member.role || 'Student';
  const photo = avatarUrl || (member.avatar_url ? resolvePdfUrl(member.avatar_url) : null);
  const staff = role !== 'Student';
  return (
    <FadeUp style={mcStyles.card}>
      <View style={[mcStyles.top, staff && { backgroundColor: '#B18A4B' }]}>
        <View style={mcStyles.topCircleA} /><View style={mcStyles.topCircleB} />
        <Text style={mcStyles.univ}>جامعة الزنتان · ليبيا</Text>
        <Text style={mcStyles.lib}>بطاقة عضوية المكتبة</Text>
      </View>

      <View style={mcStyles.avatarWrap}>
        {photo ? (
          <Image source={{ uri: photo }} style={mcStyles.avatar} />
        ) : (
          <View style={[mcStyles.avatar, mcStyles.avatarFallback]}><GoldIcon name="user" size={44} /></View>
        )}
      </View>

      <Text style={mcStyles.name} numberOfLines={1}>{member.name || '—'}</Text>
      <Text style={mcStyles.email} numberOfLines={1}>{member.email || ''}</Text>
      <View style={[mcStyles.badge, staff && { backgroundColor: '#B18A4B' }]}>
        <Text style={mcStyles.badgeTxt}>{MC_ROLE_AR[role] || role}</Text>
      </View>

      <View style={mcStyles.qrBox}>
        {member.qr ? <QRCode value={member.qr} size={qrSize} /> : <View style={{ width: qrSize, height: qrSize, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#6B5D49' }}>جاري التحميل...</Text></View>}
      </View>
      <Text style={mcStyles.hint}>يمسح الموظف هذا الرمز للتعرّف على العضو</Text>
      {member.id ? <Text style={mcStyles.id}>رقم العضوية: {String(member.id).padStart(5, '0')}</Text> : null}
    </FadeUp>
  );
}

const mcStyles = StyleSheet.create({
  card: { width: '100%', maxWidth: 340, alignSelf: 'center', backgroundColor: '#FCF9F3', borderRadius: 24, overflow: 'hidden', alignItems: 'center', borderWidth: 1, borderColor: '#D4B46A', paddingBottom: 18,
    shadowColor: '#765A28', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  top: { width: '100%', height: 96, backgroundColor: '#B18A4B', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  topCircleA: { position: 'absolute', width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(255,255,255,0.10)', top: -50, right: -30 },
  topCircleB: { position: 'absolute', width: 100, height: 100, borderRadius: 50, backgroundColor: 'rgba(61,122,118,0.30)', bottom: -45, left: -20 },
  univ: { color: '#F1E4C8', fontSize: 13, fontWeight: 'bold' },
  lib: { color: '#FCF9F3', fontSize: 18, fontWeight: '900', marginTop: 3 },
  avatarWrap: { marginTop: -38, padding: 4, borderRadius: 50, backgroundColor: '#FCF9F3' },
  avatar: { width: 76, height: 76, borderRadius: 38, borderWidth: 2.5, borderColor: '#C9A961' },
  avatarFallback: { backgroundColor: '#F6EFE2', alignItems: 'center', justifyContent: 'center' },
  name: { marginTop: 8, fontSize: 19, fontWeight: '900', color: '#382D20', paddingHorizontal: 16 },
  email: { fontSize: 13, color: '#6B5D49', marginTop: 2, paddingHorizontal: 16 },
  badge: { marginTop: 8, backgroundColor: '#B18A4B', paddingHorizontal: 14, paddingVertical: 4, borderRadius: 12 },
  badgeTxt: { color: '#FFF', fontSize: 13, fontWeight: 'bold' },
  qrBox: { marginTop: 14, padding: 10, backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1.5, borderColor: '#D4B46A' },
  hint: { marginTop: 8, fontSize: 12, color: '#6B5D49' },
  id: { marginTop: 4, fontSize: 13, fontWeight: 'bold', color: '#B18A4B' },
});

// ======================= سجل التدقيق + الإحصائيات والتقارير =======================
const T = {
  bg: '#FFFFFF', bgSoft: '#F6EFE2', card: '#FCF9F3', border: '#D4B46A', gold: '#9C7638', goldDark: '#6F552F',
  goldLight: '#C4A258', beigeBtn: '#F1E5CC', text: '#382D20', muted: '#6B5D49', danger: '#9A6B2F',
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

/* دائرة إحصائية حقيقية: النسبة تُحسب من بيانات الخادم الفعلية */
const clampPct = (n: number) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

const TrendArrow = ({ diff, suffix = '%' }: { diff: number | null; suffix?: string }) => {
  if (diff === null || !isFinite(diff)) return null;
  const up = diff >= 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: up ? '#EDF5EA' : '#F7ECE4', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 }}>
      <Text style={{ fontSize: 11, fontWeight: '900', color: up ? '#5C7F4F' : '#A2603C' }}>{up ? '▲' : '▼'} {Math.abs(Math.round(diff))}{suffix}</Text>
    </View>
  );
};

/* حلقة نسبة دقيقة على الويب والجوال: نصفا دائرة مقصوصان ويدوّران حسب الزاوية الفعلية */
const Ring = ({ pct, size = 96, color = '#B18A4B', thickness = 10, label, value, caption }: any) => {
  const p = clampPct(pct);
  const deg = p * 3.6;
  const inner = size - thickness * 2;
  const TRACK = '#EFE6D3';
  const half = (side: 'right' | 'left') => {
    const isRight = side === 'right';
    return (
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: isRight ? size / 2 : 0, width: size / 2, height: size, overflow: 'hidden' }}>
        <View style={{
          position: 'absolute', top: 0, left: isRight ? -size / 2 : 0, width: size, height: size, borderRadius: size / 2, borderWidth: thickness,
          borderColor: 'transparent',
          ...(isRight ? { borderTopColor: color, borderRightColor: color } : { borderBottomColor: color, borderLeftColor: color }),
          transform: [{ rotate: `${isRight ? Math.min(deg, 180) - 135 : deg - 315}deg` }],
        }} />
      </View>
    );
  };
  return (
    <View style={{ alignItems: 'center', gap: 3 }}>
      <View style={[{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: TRACK, overflow: 'hidden' },
        Platform.OS === 'web' ? ({ backgroundImage: `conic-gradient(${color} ${deg}deg, ${TRACK} 0deg)` } as any) : null]}>
        {Platform.OS !== 'web' && p > 0 ? half('right') : null}
        {Platform.OS !== 'web' && deg > 180 ? half('left') : null}
        <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: T.card, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: size >= 90 ? 19 : 13, fontWeight: '900', color: T.goldDark }}>{p}%</Text>
        </View>
      </View>
      {label ? <Text style={{ fontSize: 13, fontWeight: '900', color: T.text, textAlign: 'center' }}>{label}</Text> : null}
      {value ? <Text style={{ fontSize: 12, color: T.muted, fontWeight: 'bold', textAlign: 'center' }}>{value}</Text> : null}
      {caption ? <Text style={{ fontSize: 11, color: T.muted, textAlign: 'center' }}>{caption}</Text> : null}
    </View>
  );
};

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
              <Text style={[ax.chipTxt, action === a && { color: '#6B4E1E' }]}>{a ? (ACTION_AR[a] || a) : 'الكل'}</Text>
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
/* صياغة عربية صحيحة للعدد مع المعدود: 0 / 1 / 2 / 3-10 / 11+ */
const COUNT_FORMS: Record<string, [string, string, string, string, string]> = {
  book: ['لا توجد كتب', 'كتاب واحد', 'كتابان', 'كتب', 'كتاباً'],
  download: ['لا تنزيلات', 'تنزيل واحد', 'تنزيلان', 'تنزيلات', 'تنزيلاً'],
  member: ['لا أعضاء', 'عضو واحد', 'عضوان', 'أعضاء', 'عضواً'],
  month: ['', 'شهر واحد', 'شهران', 'أشهر', 'شهراً'],
};
const countWord = (n: number, kind: string, rtl = true) => {
  const v = Math.max(0, Math.round(Number(n) || 0));
  if (!rtl) { const en: any = { book: 'book', download: 'download', member: 'member', month: 'month' }; return `${v} ${en[kind]}${v === 1 ? '' : 's'}`; }
  const f = COUNT_FORMS[kind];
  if (v === 0) return f[0];
  if (v === 1) return f[1];
  if (v === 2) return f[2];
  return `${v.toLocaleString('en-US')} ${v <= 10 ? f[3] : f[4]}`;
};

const CircleStat = ({ pct, icon, title, big, desc, upLabel, upVal, downLabel, downVal, trend }: any) => (
  <View style={ax.circleCard}>
    <GoldIcon name={icon} size={30} />
    <Ring pct={pct} size={94} label={title} />
    <Text style={ax.circleBig}>{big}</Text>
    {desc ? <Text style={ax.circleDesc}>{desc}</Text> : null}
    <View style={ax.arrowRow}><Text style={[ax.arrowTxt, { color: '#5C7F4F' }]}>▲ {upVal}</Text><Text style={ax.arrowLbl}>{upLabel}</Text></View>
    <View style={ax.arrowRow}><Text style={[ax.arrowTxt, { color: '#A2603C' }]}>▼ {downVal}</Text><Text style={ax.arrowLbl}>{downLabel}</Text></View>
    {trend !== undefined ? <TrendArrow diff={trend} /> : null}
  </View>
);

export function StatsPanel({ api, token, rtl = true, isAdmin = true }: Props) {
  const stats = useFetch<any>(`${api}/admin/stats`, token);
  const top = useFetch<any[]>(`${api}/stats/top-books?limit=10`, '');
  const { width } = useWindowDimensions();
  const narrow = width < 560;
  const al: any = { textAlign: rtl ? 'right' : 'left' };
  const rowDir: any = rtl ? 'row-reverse' : 'row';
  const dl = (kind: string, ext: 'xlsx' | 'html') => Linking.openURL(`${api}/admin/export/${kind}.${ext}?token=${encodeURIComponent(token)}`).catch(() => {});

  // دمج أي صفوف مكررة بنفس اسم القسم حتى لا تتكرر المفاتيح وتُعرض الأرقام الحقيقية مرة واحدة
  const depts: any[] = useMemo(() => {
    const raw: any[] = Array.isArray(stats.data?.by_department) ? stats.data.by_department : [];
    const merged = new Map<string, any>();
    raw.forEach((d) => {
      const name = String(d.department || 'غير محدد').trim();
      const prev = merged.get(name);
      if (prev) {
        prev.books += Number(d.books) || 0;
        prev.downloads += Number(d.downloads) || 0;
        prev.downloaded_books += Number(d.downloaded_books) || 0;
      } else {
        merged.set(name, { department: name, books: Number(d.books) || 0, downloads: Number(d.downloads) || 0, downloaded_books: Number(d.downloaded_books) || 0 });
      }
    });
    return Array.from(merged.values()).sort((a, b) => b.books - a.books || b.downloads - a.downloads);
  }, [stats.data]);
  const maxDl = Math.max(1, ...depts.map((d) => d.downloads));
  const maxBooks = Math.max(1, ...depts.map((d) => d.books));
  const months: any[] = stats.data?.by_month || [];
  const maxM = Math.max(1, ...months.map((m) => m.downloads));
  const totalM = months.reduce((sum, m) => sum + (m.downloads || 0), 0);
  const bestMonth = months.reduce((best: any, m) => (!best || m.downloads > best.downloads ? m : best), null);
  const topList: any[] = Array.isArray(top.data) ? top.data : [];
  const maxTop = Math.max(1, ...topList.map((b) => b.DownloadsCount));
  const monthLabel = (m: string) => `${m.slice(5)}/${m.slice(2, 4)}`;

  // نسب التنزيل الحقيقية (تُحسب من بيانات السيرفر الفعلية، لا من قيم ثابتة)
  const membersCount = Number(stats.data?.members) || 0;
  const downloadUsers = Number(stats.data?.download_users) || 0;
  const totalDeptBooks = depts.reduce((sum, d) => sum + d.books, 0);
  const totalDownloadedBooks = depts.reduce((sum, d) => sum + (d.downloaded_books || 0), 0);
  const totalDeptDownloads = depts.reduce((sum, d) => sum + d.downloads, 0);
  const topDept = depts.reduce((best: any, d: any) => (!best || d.downloads > best.downloads ? d : best), null);
  const booksDlPct = totalDeptBooks ? (totalDownloadedBooks / totalDeptBooks) * 100 : 0;
  const topDeptPct = totalDeptDownloads ? ((topDept?.downloads || 0) / totalDeptDownloads) * 100 : 0;
  const downloadUsersPct = membersCount ? (downloadUsers / membersCount) * 100 : 0;
  const thisMonth = months.length ? Number(months[months.length - 1].downloads) || 0 : 0;
  const prevMonth = months.length > 1 ? Number(months[months.length - 2].downloads) || 0 : 0;
  const monthDiff = prevMonth > 0 ? ((thisMonth - prevMonth) / prevMonth) * 100 : (thisMonth > 0 ? 100 : null);
  const monthShare = totalM ? (thisMonth / totalM) * 100 : 0;

  return (
    <View style={{ gap: 14 }}>
      {stats.loading ? <ActivityIndicator color={T.gold} size="large" /> : stats.err ? <Text style={[ax.err, al]}>{stats.err}</Text> : (
        <>
          {/* ملخص دائري بإحصاءات حقيقية وأسهم */}
          <View style={ax.card}>
            <Text style={[ax.h2, al]}>{rtl ? 'ملخص الإحصاءات (دوائر وأسهم)' : 'Stats summary (rings & arrows)'}</Text>
            <View style={{ flexDirection: rowDir, flexWrap: 'wrap', gap: 12, justifyContent: 'space-around', paddingVertical: 6 }}>
              <CircleStat
                icon="folder" title={rtl ? 'الكتب التي نُزّلت' : 'Downloaded books'} pct={booksDlPct}
                big={countWord(totalDownloadedBooks, 'book', rtl)}
                desc={rtl ? `نُزّلت من أصل ${countWord(totalDeptBooks, 'book')} منشورة` : `of ${totalDeptBooks} published`}
                upLabel={rtl ? 'إجمالي التنزيلات' : 'total downloads'} upVal={totalDeptDownloads}
                downLabel={rtl ? 'كتب بلا تنزيل' : 'never downloaded'} downVal={Math.max(0, totalDeptBooks - totalDownloadedBooks)} />
              <CircleStat
                icon="chart" title={rtl ? 'أكثر الأقسام تنزيلاً' : 'Top downloaded section'} pct={topDeptPct}
                big={countWord(topDept?.downloads || 0, 'download', rtl)}
                desc={topDept ? (rtl ? `في قسم «${topDept.department}» من ${countWord(totalDeptDownloads, 'download')}` : `in ${topDept.department} of ${totalDeptDownloads}`) : (rtl ? 'لا توجد بيانات' : 'no data')}
                upLabel={topDept?.department || (rtl ? 'لا يوجد' : 'none')} upVal={topDept?.downloads || 0}
                downLabel={rtl ? 'بقية الأقسام' : 'other sections'} downVal={Math.max(0, totalDeptDownloads - (topDept?.downloads || 0))} />
              <CircleStat
                icon="user" title={rtl ? 'أعضاء نزّلوا كتباً' : 'Members who downloaded'} pct={downloadUsersPct}
                big={countWord(downloadUsers, 'member', rtl)}
                desc={rtl ? `نزّلوا كتباً من أصل ${countWord(membersCount, 'member')}` : `of ${membersCount} members`}
                upLabel={rtl ? 'نزّلوا' : 'downloaded'} upVal={downloadUsers}
                downLabel={rtl ? 'لم ينزّلوا' : 'never downloaded'} downVal={Math.max(0, membersCount - downloadUsers)} />
              <CircleStat
                icon="calendar" title={rtl ? 'تنزيلات هذا الشهر' : 'Downloads this month'} pct={monthShare}
                big={countWord(thisMonth, 'download', rtl)}
                desc={rtl ? `من ${countWord(totalM, 'download')} في آخر ${months.length || 6} أشهر` : `of ${totalM} in ${months.length || 6} months`}
                upLabel={rtl ? 'إجمالي 6 أشهر' : '6-month total'} upVal={totalM}
                downLabel={rtl ? 'الشهر السابق' : 'previous month'} downVal={prevMonth}
                trend={monthDiff} />
            </View>
          </View>

          <View style={[ax.grid, { flexDirection: rowDir }]}>
            {/* التنزيلات والكتب لكل قسم */}
            <View style={[ax.card, ax.gridCol]}>
              <View style={{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={[ax.h2, al]}>📊 التنزيلات والكتب لكل قسم</Text>
              </View>
              <View style={{ flexDirection: rowDir, gap: 14, marginBottom: 10 }}>
                <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 6 }}><View style={[ax.dot, { backgroundColor: '#B18A4B' }]} /><Text style={ax.legend}>كتب</Text></View>
                <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 6 }}><View style={[ax.dot, { backgroundColor: '#E3CD97' }]} /><Text style={ax.legend}>تنزيلات</Text></View>
              </View>
              {depts.length === 0 ? <Text style={[ax.empty, al]}>لا توجد بيانات بعد.</Text> : depts.map((d, i) => (
                <View key={`${d.department}-${i}`} style={ax.deptRow}>
                  <View style={{ justifyContent: 'space-between', alignItems: 'center', gap: 8, flexDirection: rowDir }}>
                    <Text style={[ax.rowMain, al, { marginTop: 0, flex: 1 }]}>{d.department}</Text>
                    <Text style={{ fontSize: 12, fontWeight: '900', color: T.goldDark }}>
                      {d.books ? Math.round(((d.downloaded_books || 0) / d.books) * 100) : 0}% {rtl ? 'نسبة التنزيل' : 'downloaded'}
                    </Text>
                  </View>
                  <View style={[ax.barRow, { flexDirection: rowDir }]}>
                    <View style={ax.track}><View style={[ax.fill, { width: d.books ? `${Math.max(3, (d.books / maxBooks) * 100)}%` : '0%', backgroundColor: '#B18A4B' }]} /></View>
                    <Text style={ax.barVal}>{countWord(d.books, 'book')}</Text>
                  </View>
                  <View style={[ax.barRow, { flexDirection: rowDir }]}>
                    <View style={ax.track}><View style={[ax.fill, { width: d.downloads ? `${Math.max(3, (d.downloads / maxDl) * 100)}%` : '0%', backgroundColor: '#E3CD97' }]} /></View>
                    <Text style={ax.barVal}>{countWord(d.downloads, 'download')}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* التنزيلات خلال آخر 6 أشهر */}
            <View style={[ax.card, ax.gridCol]}>
              <View style={{ flexDirection: rowDir, alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text style={[ax.h2, al]}>📈 التنزيلات خلال آخر 6 أشهر</Text>
                <TrendArrow diff={monthDiff} />
              </View>
              {months.length === 0 ? <Text style={[ax.empty, al]}>لا توجد تنزيلات بعد.</Text> : (
                <>
                  <View style={{ flexDirection: rowDir, alignItems: 'flex-end', justifyContent: 'space-around', gap: 8, height: 190, paddingTop: 30, marginTop: 6 }}>
                    {months.map((m) => {
                      const best = bestMonth && m.month === bestMonth.month;
                      return (
                        <View key={m.month} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                          {best ? <View style={ax.badgeTop}><Text style={ax.badgeTopTxt}>{m.downloads}</Text></View> : <Text style={ax.barVal}>{m.downloads}</Text>}
                          <View style={{ width: 26, maxWidth: '70%', height: Math.max(8, (m.downloads / maxM) * 120), backgroundColor: best ? '#C9A24A' : '#EADBBE', borderRadius: 8, marginTop: 4 }} />
                          <Text style={[ax.barVal, { marginTop: 6 }]}>{monthLabel(m.month)}</Text>
                        </View>
                      );
                    })}
                  </View>
                  <View style={ax.kvRow}><Text style={ax.kvVal}>{bestMonth ? monthLabel(bestMonth.month) : '-'}</Text><Text style={ax.kvKey}>أعلى شهر</Text></View>
                  <View style={ax.kvRow}><Text style={ax.kvVal}>{totalM}</Text><Text style={ax.kvKey}>إجمالي آخر 6 أشهر</Text></View>
                  <View style={ax.kvRow}><TrendArrow diff={monthDiff} /><Text style={ax.kvKey}>مقارنة بالشهر السابق</Text></View>
                </>
              )}
            </View>
          </View>
        </>
      )}

      {/* الأكثر تنزيلاً */}
      <View style={ax.card}>
        <Text style={[ax.h2, al]}>🏆 الأكثر تنزيلاً</Text>
        {top.loading ? <ActivityIndicator color={T.gold} /> : topList.length === 0 ? <Text style={[ax.empty, al]}>لم يُنزَّل أي كتاب بعد.</Text> : topList.map((b, i) => (
          <View key={b.id} style={[ax.topRow, { flexDirection: rowDir }]}>
            <View style={ax.rank}><Text style={ax.rankTxt}>{i + 1}</Text></View>
            <View style={{ flex: 1 }}>
              <Text style={[ax.rowMain, al, { marginTop: 0 }]} numberOfLines={2}>{b.Title}</Text>
              <Text style={[ax.rowSub, al]}>{b.Department || 'عام'}</Text>
              <View style={[ax.barRow, { flexDirection: rowDir }]}>
                <View style={ax.track}><View style={[ax.fill, { width: b.DownloadsCount ? `${Math.max(4, (b.DownloadsCount / maxTop) * 100)}%` : '0%', backgroundColor: '#C9A24A' }]} /></View>
                <Text style={ax.barVal}>{b.DownloadsCount}</Text>
              </View>
            </View>
          </View>
        ))}
      </View>

      {/* تصدير التقارير */}
      <View style={ax.card}>
        <Text style={[ax.h2, al]}>🧾 تصدير التقارير</Text>
        <Text style={[ax.sub, al]}>Excel يُنزَّل مباشرة. "PDF" يفتح صفحة جاهزة، اختر منها طباعة ← حفظ كـ PDF.</Text>
        {(isAdmin ? [['members', '👥 الأعضاء'], ['downloads', '📥 التنزيلات'], ['books', '📚 الكتب']] : [['books', '📚 الكتب']]).map(([k, l]) => (
          <View key={k} style={{ flexDirection: rowDir, alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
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
  card: { backgroundColor: T.card, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: T.border, shadowColor: '#8A7658', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  h2: { fontSize: 18, fontWeight: '900', color: T.goldDark, marginBottom: 8 },
  sub: { fontSize: 14, color: T.muted, lineHeight: 22 },
  empty: { fontSize: 15, color: T.muted, paddingVertical: 8 },
  err: { fontSize: 15, color: T.danger, fontWeight: 'bold' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: T.border, backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' },
  chipTxt: { fontSize: 14, fontWeight: 'bold', color: T.goldDark },
  badge: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  badgeTxt: { fontSize: 14, fontWeight: '900' },
  time: { fontSize: 13, color: T.muted },
  rowMain: { fontSize: 15, fontWeight: 'bold', color: T.text, marginTop: 6 },
  rowSub: { fontSize: 13, color: T.muted, marginTop: 2, lineHeight: 20 },
  ip: { fontSize: 12, color: T.muted, marginTop: 4 },
  btn: { paddingVertical: 10, paddingHorizontal: 18, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  btnGold: { backgroundColor: T.beigeBtn, borderColor: T.goldLight },
  btnLight: { backgroundColor: '#FFFFFF', borderColor: '#D4B46A' },
  btnTxt: { color: '#6B4E1E', fontWeight: '900', fontSize: 15 },
  /* شريط الملخص */
  strip: { backgroundColor: T.card, borderRadius: 20, borderWidth: 1, borderColor: T.border, paddingVertical: 14, shadowColor: '#8A7658', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  stripItem: { flex: 1, alignItems: 'center', paddingVertical: 4, paddingHorizontal: 6 },
  stripItemNarrow: { flexGrow: 1, flexBasis: '44%', backgroundColor: T.card, borderRadius: 18, borderWidth: 1, borderColor: T.border, paddingVertical: 14 },
  stripIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#F4EAD3', borderWidth: 1, borderColor: '#D4B46A', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  tileN: { fontSize: 28, fontWeight: '900', color: T.goldDark },
  tileL: { fontSize: 14, color: T.muted, fontWeight: 'bold' },
  circleCard: { flexGrow: 1, flexBasis: 168, maxWidth: 260, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: T.border, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 10, alignItems: 'center', gap: 5 },
  circleBig: { fontSize: 22, fontWeight: '900', color: T.text },
  circleDesc: { fontSize: 12, color: T.muted, fontWeight: 'bold', textAlign: 'center', lineHeight: 18 },
  arrowRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  arrowTxt: { fontSize: 12, fontWeight: '900' },
  arrowLbl: { fontSize: 11, color: T.muted, fontWeight: 'bold' },
  grid: { flexWrap: 'wrap', gap: 14, alignItems: 'flex-start' },
  gridCol: { flexGrow: 1, flexBasis: 340, minWidth: 280 },
  deptRow: { marginBottom: 14, paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#F1E8D6' },
  barRow: { alignItems: 'center', gap: 10, marginTop: 6 },
  track: { flex: 1, height: 8, borderRadius: 4, backgroundColor: '#F1E8D6', overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  barVal: { fontSize: 13, color: T.muted, fontWeight: 'bold', minWidth: 84, textAlign: 'center' },
  dot: { width: 10, height: 10, borderRadius: 5 },
  legend: { fontSize: 13, color: T.muted, fontWeight: 'bold' },
  badgeTop: { backgroundColor: '#F1E5CC', borderWidth: 1, borderColor: '#D6B76D', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  badgeTopTxt: { fontSize: 12, fontWeight: '900', color: '#6B4E1E' },
  kvRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#F1E8D6' },
  kvKey: { fontSize: 14, color: T.muted, fontWeight: 'bold' },
  kvVal: { fontSize: 15, color: T.text, fontWeight: '900' },
  topRow: { alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1E8D6' },
  rank: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F1E5CC', borderWidth: 1, borderColor: '#D6B76D', alignItems: 'center', justifyContent: 'center' },
  rankTxt: { fontSize: 14, fontWeight: '900', color: '#6B4E1E' },
});