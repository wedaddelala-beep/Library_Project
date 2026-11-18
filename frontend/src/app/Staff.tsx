import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  StyleSheet, Text as RNText, View, TextInput, ScrollView, TouchableOpacity, SafeAreaView, Modal, Alert as RNAlert,
  Linking, Image, Platform, useWindowDimensions, ActivityIndicator, Pressable,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import Constants from 'expo-constants';


// ترجمة واجهات النظام محلياً دون الحاجة إلى اتصال بخدمة ترجمة خارجية.
let ACTIVE_LANGUAGE: 'ar' | 'en' = 'ar';
const UI_TRANSLATIONS: Record<string, string> = {
  'الملف الشخصي':'Profile','تغيير الصورة الشخصية 📷':'Change profile photo 📷','طالب جامعة الزنتان':'University of Zintan Student',
  'رقم القيد:':'Student ID:','بحث بمسح الباركود':'Scan barcode','عرض كود الـ QR الخاص بي 📱':'Show my QR code 📱',
  'حساب طالب موثق ✔':'Verified student account ✔','تغيير كلمة المرور والخصوصية':'Change password & privacy',
  'تصفح جميع الكتب':'Browse all books','مشاريع التخرج':'Graduation projects','عرض كل الكتب':'Show all books','مفضلتي':'My favorites',
  'تنزيلاتي':'My downloads','حجوزاتي واستعاراتي':'My reservations & loans','أنشطة الكلية والمكتبة':'Faculty & library activities',
  'ابحث عن كتاب، مؤلف، مشروع، أو نشاط...':'Search for a book, author, project, or activity...',
  'ابحث عن كتاب، مشروع، نشاط...':'Search for a book, project, or activity...',
  'مكتبة جامعة الزنتان':'Faculty of Science Library - University of Zintan',
  'مكتبة كلية العلوم':'Faculty of Science Library','الأقسام':'Departments','الأقسام العلمية':'Academic Departments',
  'الكتب':'Books','جميع الكتب':'All Books','المشاريع':'Projects','الأنشطة':'Activities','عن الكلية':'About the Faculty',
  'عن الكلية والمكتبة':'About the Faculty & Library','الرئيسية':'Dashboard','لوحة التحكم':'Dashboard',
  'الصفحات':'Pages','إضافة وإدارة':'Add & Manage','حسابي':'My Account','تسجيل الخروج':'Log out',
  'تغيير كلمة المرور':'Change Password','الموظف':'Staff Member','أمين مكتبة':'Librarian',
  'إضافة كتاب':'Add Book','تعديل الكتاب':'Edit Book','عنوان الكتاب':'Book Title','المؤلف':'Author',
  'القسم العلمي':'Academic Department','تصنيف الكتاب':'Book Category','تاريخ إصدار الكتاب':'Publication Date',
  'إغلاق':'Close','حفظ':'Save','إلغاء':'Cancel','حذف':'Delete','تعديل':'Edit','قراءة':'Read',
  'تنزيل':'Download','بحث':'Search','عرض التفاصيل':'View Details','لا توجد كتب':'No books found',
  'لا توجد أقسام':'No departments found','إضافة قسم':'Add Department','إدارة الأقسام':'Manage Departments',
  'إضافة نشاط':'Add Activity','إضافة مشروع':'Add Project','عرض الكتب':'View Books','عرض المشاريع':'View Projects',
  'اسم القسم':'Department Name','الصورة':'Image','اختيار صورة':'Choose Image','رفع':'Upload',
  'الكل':'All','متاح':'Available','غير متاح':'Unavailable','منشور':'Published','بانتظار الموافقة':'Pending Approval',
  'عدد الكتب':'Number of Books','عدد المشاريع':'Number of Projects','عدد الأنشطة':'Number of Activities',
  'اللغة':'Language','English':'English','عربي':'العربية','العربية':'Arabic',
  'تاريخ الإصدار غير محدد':'Publication date not specified','غير محدد':'Not specified',
  '📖 قراءة':'📖 Read','📅 تاريخ الإصدار:':'📅 Publication date:',
};
function translateNode(node: any): any {
  if (typeof node === 'string') return ACTIVE_LANGUAGE === 'en' ? (UI_TRANSLATIONS[node] || node) : node;
  if (Array.isArray(node)) return node.map(translateNode);
  if (React.isValidElement(node) && (node as any).props?.children !== undefined) {
    return React.cloneElement(node as any, undefined, translateNode((node as any).props.children));
  }
  return node;
}
function Text(props: any) {
  const { children, ...rest } = props;
  return <RNText {...rest}>{translateNode(children)}</RNText>;
}

// Alert.alert لا يعمل على الويب؛ هذا البديل يعمل على الويب والهاتف
const Alert = {
  alert: (title: string, msg?: string, buttons?: any) => {
    if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.alert(msg ? `${title}\n${msg}` : title); }
    else RNAlert.alert(title, msg, buttons);
  },
};

// عنوان الخادم: نفس جهاز التطبيق على الويب، أو عنوان Expo على الهاتف
const getServerHost = () => {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname || '127.0.0.1';
  const c = Constants as any;
  const hostValue = c.expoConfig?.hostUri || c.expoConfig?.debuggerHost || c.manifest?.debuggerHost || c.manifest2?.extra?.expoClient?.hostUri || '';
  return String(hostValue).split(':')[0] || '127.0.0.1';
};
const HOST = getServerHost();
const API_BASE_URL = `http://${HOST}:5000/api`;
const SERVER_URL = `http://${HOST}:5000`;

const COLLEGE_DEPARTMENTS = [
  'قسم علم التقنية الحيوية', 'قسم علم النبات', 'قسم الكيمياء',
  'قسم علم الحاسوب', 'قسم علم البيئة', 'قسم الجيولوجيا',
  'قسم الرياضيات', 'قسم الأحياء الدقيقة', 'قسم الفيزياء',
  'قسم الإحصاء', 'قسم علم الحيوان',
];

// الأقسام والتصنيفات المستخدمة عند إضافة الكتب والمشاريع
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

/* ====== مولّد QR بدون مكتبات خارجية (نفس المستخدم في بقية الشاشات) ====== */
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
function QRCode({ value, size = 200, color = '#A67C2E', background = '#FFFFFF', quiet = 2 }: QRProps) {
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

// ============================================================================
// واجهة الموظفين (أمين المكتبة) - ألوان البيج والذهبي والأبيض
// كل شيء في قائمة واحدة تُفتح بالضغط على زر الملف الشخصي.
// الصلاحيات تأتي من الخادم (/me/permissions) ويتحكم بها المدير من لوحته.
// ============================================================================
const S = {
  bg: '#FBF4E2', card: '#FFFFFF', beige: '#F5EBD6', beige2: '#EFE2BF', border: '#E8D5A6',
  gold: '#B8893A', goldDark: '#8A6A2A', goldLight: '#D4AF37', text: '#5A4824', muted: '#9A8860',
};

const notify = (title: string, msg: string = '') => {
  if (Platform.OS === 'web') { if (typeof window !== 'undefined') window.alert(msg ? `${title}\n${msg}` : title); }
  else Alert.alert(title, msg);
};
const confirmAction = (title: string, msg: string) => new Promise<boolean>((resolve) => {
  if (Platform.OS === 'web') { resolve(typeof window !== 'undefined' ? window.confirm(`${title}\n${msg}`) : false); return; }
  Alert.alert(title, msg, [
    { text: 'إلغاء', style: 'cancel', onPress: () => resolve(false) },
    { text: 'تأكيد', onPress: () => resolve(true) },
  ]);
});

let TOKEN = '';
const authHeaders = (): Record<string, string> => (TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {});
const apiRequest = async (path: string, method: string = 'GET', body?: any) => {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method, headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data: any = {};
  try { data = await res.json(); } catch (e) {}
  return { ok: res.ok, data };
};

const resolveUrl = (url: string) => {
  if (!url) return '';
  const value = String(url).trim().replace(/\\/g, '/');
  if (/^https?:\/\//i.test(value)) return value;
  const f = value.replace(/^\/?uploads\//i, '').replace(/^\/+/, '');
  return f ? `${SERVER_URL}/uploads/${f}` : '';
};

const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/jpg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
  'application/pdf': 'pdf', 'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
};
const safeFileName = (file: any, blobType?: string) => {
  const raw: string = file.name || file.fileName || (file.uri ? String(file.uri).split('?')[0].split('/').pop() : '') || '';
  if (/\.[A-Za-z0-9]{2,5}$/.test(raw)) return raw;
  return `${raw || 'upload'}.${MIME_EXT[file.mimeType || blobType || ''] || 'jpg'}`;
};
const uploadPickedFile = async (file: any): Promise<{ url: string; cover_url?: string }> => {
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
  return data;
};
const pick = (o: any, ...keys: string[]) => { for (const k of keys) if (o && o[k] != null && o[k] !== '') return o[k]; return ''; };

/* ---------- أزرار موحّدة: ذهبي / بيج / أبيض ---------- */
type BtnKind = 'gold' | 'beige' | 'white';
const GBtn = ({ label, onPress, kind = 'gold', small, disabled, style }: { label: string; onPress?: () => void; kind?: BtnKind; small?: boolean; disabled?: boolean; style?: any }) => {
  const bg = kind === 'gold' ? S.gold : kind === 'beige' ? S.beige2 : '#FFFFFF';
  const fg = kind === 'gold' ? '#FFFFFF' : S.goldDark;
  const bd = kind === 'gold' ? S.goldDark : S.gold;
  return (
    <Pressable disabled={disabled} onPress={onPress}
      style={({ pressed }: any) => [{ backgroundColor: bg, borderColor: bd, borderWidth: 1.2, borderRadius: 12, paddingVertical: small ? 7 : 11, paddingHorizontal: small ? 12 : 18, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.82, transform: [{ scale: 0.98 }] }, disabled && { opacity: 0.45 }, style]}>
      <Text style={{ color: fg, fontWeight: '800', fontSize: small ? 13 : 15 }}>{label}</Text>
    </Pressable>
  );
};

const Field = ({ label, value, onChangeText, placeholder, multiline, secure, keyboardType }: any) => (
  <View style={{ marginBottom: 10 }}>
    <Text style={st.label}>{label}</Text>
    <TextInput style={[st.input, multiline && { height: 90, textAlignVertical: 'top' }]} value={value} onChangeText={onChangeText}
      placeholder={placeholder} placeholderTextColor="#B9AB88" multiline={multiline} secureTextEntry={secure}
      keyboardType={keyboardType} autoCapitalize={secure ? 'none' : undefined} />
  </View>
);

const Chips = ({ items, selected, onSelect }: { items: { k: any; label: string }[]; selected: any; onSelect: (k: any) => void }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }} contentContainerStyle={{ gap: 6, flexDirection: 'row-reverse' }}>
    {items.map(it => (
      <TouchableOpacity key={String(it.k)} onPress={() => onSelect(it.k)} style={[st.chip, selected === it.k && st.chipOn]}>
        <Text style={[st.chipTxt, selected === it.k && { color: '#fff' }]}>{it.label}</Text>
      </TouchableOpacity>
    ))}
  </ScrollView>
);

const ModalBox = ({ visible, onClose, title, children }: any) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={st.overlay}>
      <View style={st.modalBox}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <Text style={st.modalTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={st.closeX}><Text style={{ color: S.goldDark, fontWeight: '900' }}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </View>
    </View>
  </Modal>
);

const StatTile = ({ icon, value, label, onPress }: any) => (
  <Pressable onPress={onPress} style={({ pressed }: any) => [st.stat, pressed && { opacity: 0.85 }]}>
    <Text style={{ fontSize: 26 }}>{icon}</Text>
    <Text style={st.statNum}>{value}</Text>
    <Text style={st.statLabel}>{label}</Text>
  </Pressable>
);

type NavKey = 'dashboard' | 'books' | 'projects' | 'activities' | 'categories' | 'departments' | 'pending' | 'stats';

export default function StaffScreen() {
  const [language, setLanguage] = useState<'ar' | 'en'>('ar');
  const toggleLanguage = () => { const next = language === 'ar' ? 'en' : 'ar'; ACTIVE_LANGUAGE = next; setLanguage(next); };
  const router = useRouter();
  const { width } = useWindowDimensions();

  const [user, setUser] = useState<any>(null);
  const [perms, setPerms] = useState<string[]>([]);
  const can = (k: string) => perms.includes(k);

  const [nav, setNav] = useState<NavKey>('dashboard');
  const [search, setSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [books, setBooks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [myQr, setMyQr] = useState('');

  const [detailBook, setDetailBook] = useState<any>(null);
  const [viewer, setViewer] = useState<{ url: string; title: string } | null>(null);
  const [qrModal, setQrModal] = useState(false);

  // نموذج الكتاب
  const [bookModal, setBookModal] = useState(false);
  const [editingBookId, setEditingBookId] = useState<number | null>(null);
  const [bTitle, setBTitle] = useState(''); const [bAuthor, setBAuthor] = useState('');
  const [bIsbn, setBIsbn] = useState(''); const [bIssueDate, setBIssueDate] = useState(''); const [bDept, setBDept] = useState(DEPARTMENTS[0]);
 const [bCat, setBCat] = useState<number | null>(null);
  const [bAvail, setBAvail] = useState(true); const [bNote, setBNote] = useState('');
  const [bFile, setBFile] = useState<any>(null); const [bImage, setBImage] = useState<any>(null);

  // نموذج المشروع
  const [projModal, setProjModal] = useState(false);
  const [editingProjId, setEditingProjId] = useState<number | null>(null);
  const [pTitle, setPTitle] = useState(''); const [pStudents, setPStudents] = useState('');
  const [pSupervisor, setPSupervisor] = useState(''); const [pYear, setPYear] = useState('2026');
  const [pDept, setPDept] = useState(DEPARTMENTS[3]); const [pFile, setPFile] = useState<any>(null); const [pImage, setPImage] = useState<any>(null);

  // نموذج النشاط
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const [actModal, setActModal] = useState(false);
  const [aTitle, setATitle] = useState(''); const [aDesc, setADesc] = useState('');
  const [aDate, setADate] = useState(todayStr()); const [aDept, setADept] = useState(''); const [aImage, setAImage] = useState<any>(null);

  // نموذج القسم
  const [catModal, setCatModal] = useState(false);
  const [editingCatId, setEditingCatId] = useState<number | null>(null);
  const [cName, setCName] = useState(''); const [cImage, setCImage] = useState<any>(null);

  // تغيير كلمة المرور بكود البريد
  const [pwModal, setPwModal] = useState(false);
  const [pwStep, setPwStep] = useState<1 | 2>(1);
  const [pwCode, setPwCode] = useState(''); const [pwNew, setPwNew] = useState(''); const [pwConf, setPwConf] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const fetchAll = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem('userData');
      if (!stored) { router.replace('/index'); return; }
      const u = JSON.parse(stored);
      const role = String(u?.role || '').toLowerCase();
      if (role === 'admin') { router.replace('/admin'); return; }
      if (role !== 'librarian') { router.replace('/home'); return; }
      setUser(u); TOKEN = u?.token || '';

      const rp = await fetch(`${API_BASE_URL}/me/permissions`, { headers: authHeaders() });
      if (rp.status === 401) { await AsyncStorage.removeItem('userData'); router.replace('/index'); return; }
      if (rp.ok) { const j = await rp.json(); setPerms(Array.isArray(j.permissions) ? j.permissions : []); }

      const [rb, rpj, ra, rc] = await Promise.all([
        fetch(`${API_BASE_URL}/admin/books`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/admin/projects`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/activities`),
        fetch(`${API_BASE_URL}/categories`),
      ]);
      if (rb.ok) setBooks(await rb.json());
      if (rpj.ok) setProjects(await rpj.json());
      if (ra.ok) setActivities(await ra.json());
      if (rc.ok) setCategories(await rc.json());
      try { const rr = await fetch(`${API_BASE_URL}/admin/activity-participation`, { headers: authHeaders() }); if (rr.ok) setRequests(await rr.json()); else setRequests([]); } catch (e) {}
      try { const rs = await fetch(`${API_BASE_URL}/admin/stats`, { headers: authHeaders() }); if (rs.ok) setStats(await rs.json()); else setStats(null); } catch (e) {}
      try { const rq = await fetch(`${API_BASE_URL}/me/qr`, { headers: authHeaders() }); if (rq.ok) { const q = await rq.json(); setMyQr(q.qr || ''); } } catch (e) {}
    } catch (e) {
      notify('خطأ شبكة', 'تعذر الاتصال بالخادم');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const logout = async () => {
    // امسح جلسة الموظف محلياً أولاً حتى لا يبقى داخل الواجهة إذا تعذر الاتصال بالخادم
    const oldToken = TOKEN;
    try { await AsyncStorage.multiRemove(['userData']); } catch (e) { await AsyncStorage.removeItem('userData'); }
    TOKEN = '';
    setUser(null);
    setMenuOpen(false);
    router.replace('/index');
    // إبلاغ الخادم بانتهاء الجلسة دون تعطيل الانتقال إلى شاشة الدخول
    if (oldToken) {
      fetch(`${API_BASE_URL}/logout`, { method: 'POST', headers: { Authorization: `Bearer ${oldToken}` } }).catch(() => {});
    }
  };

  const go = (k: NavKey) => { setNav(k); setSearch(''); setMenuOpen(false); };

  const q = search.trim().toLowerCase();
  const match = (...vals: any[]) => !q || vals.some(v => String(v || '').toLowerCase().includes(q));
  const pendingBooks = books.filter(b => !b.IsApproved);
  const pendingProjects = projects.filter(p => !p.IsApproved);
  const pendingReq = requests.filter(r => r.Status === 'Pending');
  const pendingCount = (can('uploads.approve') ? pendingBooks.length + pendingProjects.length : 0) + (can('participation.review') ? pendingReq.length : 0);

  /* ---------- فتح الملفات ---------- */
  const openFile = (url: string, title: string) => {
    if (!url) { notify('تنبيه', 'لا يوجد ملف مرفق'); return; }
    const base = resolveUrl(url);
    const full = TOKEN ? `${base}?token=${encodeURIComponent(TOKEN)}` : base;
    if (Platform.OS === 'web') setViewer({ url: full, title });
    else Linking.openURL(full).catch(() => notify('خطأ', 'تعذر فتح الملف'));
  };

  /* ---------- اختيار الملفات ---------- */
  const pickDoc = async (setter: (f: any) => void) => {
    try {
      const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'], copyToCacheDirectory: true });
      if (!r.canceled && r.assets?.length) setter(r.assets[0]);
    } catch (e) { notify('خطأ', 'تعذر اختيار الملف'); }
  };
  const changeStaffAvatar = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [1, 1], quality: 0.85 });
      if (r.canceled || !r.assets?.length) return;
      const up = await uploadPickedFile(r.assets[0]);
      const { ok, data } = await apiRequest('/me/profile', 'PUT', { avatar_url: up.url });
      if (!ok) throw new Error(data.error || 'تعذر حفظ الصورة');
      const updated = { ...user, avatar_url: up.url };
      setUser(updated);
      await AsyncStorage.setItem('userData', JSON.stringify(updated));
      notify('تم ✅', 'تم حفظ صورتك الشخصية');
    } catch (e: any) { notify('خطأ', e?.message || 'تعذر تحديث الصورة'); }
  };

  const pickImg = async (setter: (f: any) => void) => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, allowsEditing: true, aspect: [3, 4], quality: 0.85 });
      if (!r.canceled && r.assets?.length) setter(r.assets[0]);
    } catch (e) { notify('خطأ', 'تعذر اختيار الصورة'); }
  };

  /* ---------- الكتب ---------- */
  const openBookForm = (b?: any) => {
    setEditingBookId(b ? b.id : null);
    setBTitle(b ? pick(b, 'Title') : ''); setBAuthor(b ? pick(b, 'Author') : ''); setBIsbn(b ? pick(b, 'ISBN') : ''); setBIssueDate(b ? String(b.PublicationDate || (b.PublicationYear ? `${b.PublicationYear}-01-01` : '')) : `${new Date().getFullYear()}-01-01`);
    setBDept(b?.Department || DEPARTMENTS[0]);
    setBCat(b?.category_id ?? null); setBAvail(b ? b.is_available !== false : true); setBNote(b?.unavailable_note || '');
    setBFile(null); setBImage(null); setDetailBook(null); setBookModal(true);
  };
  const saveBook = async () => {
    if (!bTitle.trim()) { notify('تنبيه', 'املأ حقل عنوان الكتاب'); return; }
    if (!bAuthor.trim()) { notify('تنبيه', 'املأ حقل المؤلف'); return; }
    if (!/^\d{4}$/.test((bIssueDate || '').slice(0, 4))) { notify('تنبيه', 'اختر سنة النشر'); return; }
    if (!editingBookId && !bFile) { notify('تنبيه', 'املأ حقل ملف PDF'); return; }
    setSaving(true);
    try {
      let pdfUrl = ''; let imageUrl = '';
      if (bFile) {
        const up = await uploadPickedFile(bFile);
        pdfUrl = up.url;
        if (!bImage && up.cover_url) imageUrl = up.cover_url;   // غلاف أول صفحة تلقائياً
      }
      if (bImage) imageUrl = (await uploadPickedFile(bImage)).url;
      const payload = {
        title: bTitle, author: bAuthor, isbn: bIsbn.trim() || null, department: bDept,
        publication_year: Number((bIssueDate || '').slice(0, 4)) || new Date().getFullYear(), publication_date: bIssueDate.trim() || null, pdf_url: pdfUrl, image_url: imageUrl, category_id: bCat,
        is_available: bAvail, unavailable_note: bAvail ? '' : bNote.trim(),
      };
      const { ok, data } = editingBookId ? await apiRequest(`/books/${editingBookId}`, 'PUT', payload) : await apiRequest('/books', 'POST', payload);
      if (ok) { notify('تم ✅', editingBookId ? 'تم تعديل الكتاب' : 'تمت إضافة الكتاب'); setBookModal(false); await fetchAll(); setNav('books'); }
      else notify('خطأ ❌', data.error || 'فشل الحفظ');
    } catch (e: any) { notify('خطأ', e?.message || 'تعذر الاتصال'); }
    finally { setSaving(false); }
  };
  const deleteItem = async (type: 'book' | 'project', id: number, name: string) => {
    if (!(await confirmAction('تأكيد الحذف', `هل تريد حذف "${name}" نهائياً؟`))) return;
    const { ok, data } = await apiRequest(`/admin/delete/${type}/${id}`, 'DELETE');
    if (ok) { setDetailBook(null); notify('تم الحذف'); fetchAll(); } else notify('خطأ ❌', data.error || '');
  };
  const approve = async (type: 'book' | 'project', id: number) => {
    const { ok, data } = await apiRequest(`/admin/approve/${type}/${id}`, 'PUT');
    if (ok) { notify('تم ✅', 'تم القبول والنشر'); setDetailBook(null); fetchAll(); } else notify('خطأ', data.error || '');
  };
  const generateCovers = async () => {
    setMenuOpen(false);
    const { ok, data } = await apiRequest('/admin/covers/generate', 'POST');
    if (ok) {
      notify('أغلفة الكتب', `تم توليد ${data.generated} غلاف${data.failed ? ` · تعذّر ${data.failed}` : ''}${data.remaining ? `\nمتبقٍ ${data.remaining} كتاب، اضغط الأمر مرة أخرى للمتابعة.` : ''}`);
      fetchAll();
    } else notify('خطأ ❌', data.error || '');
  };

  /* ---------- المشاريع ---------- */
  const openProjForm = (p?: any) => {
    setEditingProjId(p ? p.id : null);
    setPTitle(p ? pick(p, 'Title') : ''); setPStudents(p ? pick(p, 'Students') : ''); setPSupervisor(p ? pick(p, 'Supervisor') : '');
    setPYear(p ? String(pick(p, 'Year') || '2026') : '2026'); setPDept(p?.Department || DEPARTMENTS[3]);
    setPFile(null); setPImage(null); setProjModal(true);
  };
  const saveProject = async () => {
    if (!pTitle.trim()) { notify('تنبيه', 'املأ حقل عنوان المشروع'); return; }
    if (!pStudents.trim()) { notify('تنبيه', 'املأ حقل أسماء الطلبة'); return; }
    if (!pSupervisor.trim()) { notify('تنبيه', 'املأ حقل المشرف'); return; }
    if (!/^\d{4}$/.test(pYear.trim())) { notify('تنبيه', 'اختر سنة المشروع'); return; }
    if (!editingProjId && !pFile) { notify('تنبيه', 'املأ حقل ملف PDF'); return; }
    setSaving(true);
    try {
      const pdfUrl = pFile ? (await uploadPickedFile(pFile)).url : '';
      const imageUrl = pImage ? (await uploadPickedFile(pImage)).url : '';
      const payload = { title: pTitle, students: pStudents, supervisor: pSupervisor, year: pYear, department: pDept, pdf_url: pdfUrl, image_url: imageUrl };
      const { ok, data } = editingProjId ? await apiRequest(`/projects/${editingProjId}`, 'PUT', payload) : await apiRequest('/projects', 'POST', payload);
      if (ok) { notify('نجاح ✅', editingProjId ? 'تم تعديل المشروع' : 'تم النشر'); setProjModal(false); await fetchAll(); setNav('projects'); }
      else notify('خطأ ❌', data.error || 'فشل الحفظ');
    } catch (e: any) { notify('خطأ', e?.message || 'تعذر الاتصال'); }
    finally { setSaving(false); }
  };

  /* ---------- الأنشطة ---------- */
  const openActForm = () => { setATitle(''); setADesc(''); setADate(todayStr()); setADept(''); setAImage(null); setActModal(true); };
  const saveActivity = async () => {
    if (!aTitle.trim()) { notify('تنبيه', 'أدخل عنوان النشاط'); return; }
    if (aDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(aDate.trim())) { notify('تنبيه', 'اكتب التاريخ بصيغة 2026-11-30'); return; }
    setSaving(true);
    try {
      const imageUrl = aImage ? (await uploadPickedFile(aImage)).url : '';
      const { ok, data } = await apiRequest('/activities', 'POST', { title: aTitle, description: aDesc, date: aDate.trim(), image_url: imageUrl, department: aDept });
      if (ok) { notify('نجاح ✅', 'تمت إضافة النشاط'); setActModal(false); await fetchAll(); setNav('activities'); }
      else notify('خطأ ❌', data.error || 'فشل الإضافة');
    } catch (e: any) { notify('خطأ', e?.message || 'تعذر الاتصال'); }
    finally { setSaving(false); }
  };
  const deleteActivity = async (a: any) => {
    if (!(await confirmAction('تأكيد الحذف', `حذف النشاط "${a.Title}"؟`))) return;
    const { ok, data } = await apiRequest(`/activities/${a.id}`, 'DELETE');
    if (ok) { notify('تم الحذف'); fetchAll(); } else notify('خطأ ❌', data.error || '');
  };
  const reviewRequest = async (id: number, status: 'Approved' | 'Rejected') => {
    const { ok, data } = await apiRequest(`/admin/activity-participation/${id}`, 'PUT', { status });
    if (ok) { notify('تم', data.message || ''); fetchAll(); } else notify('خطأ ❌', data.error || '');
  };

  /* ---------- الأقسام ---------- */
  const openCatForm = (c?: any) => { setEditingCatId(c ? c.id : null); setCName(c ? c.Name : ''); setCImage(null); setCatModal(true); };
  const saveCategory = async () => {
    if (!cName.trim()) { notify('تنبيه', 'أدخل اسم القسم'); return; }
    setSaving(true);
    try {
      const imageUrl = cImage ? (await uploadPickedFile(cImage)).url : '';
      const body = { name: cName.trim(), image_url: imageUrl };
      const { ok, data } = editingCatId ? await apiRequest(`/categories/${editingCatId}`, 'PUT', body) : await apiRequest('/categories', 'POST', body);
      if (ok) { notify('تم ✅', data.message || ''); setCatModal(false); fetchAll(); } else notify('خطأ ❌', data.error || '');
    } catch (e: any) { notify('خطأ', e?.message || 'تعذر الاتصال'); }
    finally { setSaving(false); }
  };
  const deleteCategory = async (c: any) => {
    if (!(await confirmAction('تأكيد الحذف', `حذف القسم "${c.Name}"؟ ستبقى كتبه بدون قسم.`))) return;
    const { ok, data } = await apiRequest(`/categories/${c.id}`, 'DELETE');
    if (ok) { notify('تم الحذف'); fetchAll(); } else notify('خطأ ❌', data.error || '');
  };

  /* ---------- كلمة المرور (كود يصل إلى البريد) ---------- */
  const closePw = () => { setPwModal(false); setPwStep(1); setPwCode(''); setPwNew(''); setPwConf(''); };
  const sendPwCode = async () => {
    setPwBusy(true);
    try {
      const { ok, data } = await apiRequest('/password/request-code', 'POST', {});
      if (ok) { setPwStep(2); notify('تم الإرسال', 'أُرسل كود التحقق إلى بريدك (صالح 10 دقائق).'); }
      else notify('خطأ ❌', data.error || 'تعذر إرسال الكود');
    } finally { setPwBusy(false); }
  };
  const savePw = async () => {
    if (pwNew.length < 8) { notify('تنبيه', 'كلمة المرور الجديدة 8 أحرف على الأقل'); return; }
    if (pwNew !== pwConf) { notify('تنبيه', 'تأكيد كلمة المرور غير مطابق'); return; }
    setPwBusy(true);
    try {
      const { ok, data } = await apiRequest('/users/change-password', 'PUT', { code: pwCode.trim(), new_password: pwNew });
      if (ok) { notify('تم ✅', 'تم تغيير كلمة المرور'); closePw(); } else notify('خطأ ❌', data.error || 'فشل التغيير');
    } finally { setPwBusy(false); }
  };

  /* ---------- القائمة الواحدة ---------- */
  type MenuItem = { icon: string; label: string; onPress: () => void; badge?: number; active?: boolean };
  const pages: MenuItem[] = [
    { icon: '🏠', label: 'الرئيسية', onPress: () => go('dashboard'), active: nav === 'dashboard' },
    { icon: '📚', label: 'الكتب', onPress: () => go('books'), badge: books.length, active: nav === 'books' },
    { icon: '🎓', label: 'مشاريع التخرج', onPress: () => go('projects'), badge: projects.length, active: nav === 'projects' },
    { icon: '🏛️', label: 'الأنشطة', onPress: () => go('activities'), badge: activities.length, active: nav === 'activities' },
    { icon: '🗂️', label: 'أقسام الكتب والمكتبة', onPress: () => go('categories'), badge: categories.length, active: nav === 'categories' },
    { icon: '🏛️', label: 'أقسام الكلية', onPress: () => go('departments'), badge: COLLEGE_DEPARTMENTS.length, active: nav === 'departments' },
    ...(can('uploads.approve') || can('participation.review') ? [{ icon: '⏳', label: 'الطلبات المعلقة', onPress: () => go('pending'), badge: pendingCount, active: nav === 'pending' }] : []),
    ...(can('reports.books') ? [{ icon: '📈', label: 'الإحصائيات', onPress: () => go('stats'), active: nav === 'stats' }] : []),
  ];
  const quick: MenuItem[] = [
    ...(can('books.add') ? [{ icon: '➕', label: 'إضافة كتاب', onPress: () => { setMenuOpen(false); openBookForm(); } }] : []),
    ...(can('projects.add') ? [{ icon: '➕', label: 'إضافة مشروع تخرج', onPress: () => { setMenuOpen(false); openProjForm(); } }] : []),
    ...(can('activities.manage') ? [{ icon: '➕', label: 'إضافة نشاط', onPress: () => { setMenuOpen(false); openActForm(); } }] : []),
    ...(can('books.edit') ? [{ icon: '🖼️', label: 'توليد أغلفة الكتب الناقصة', onPress: generateCovers }] : []),
  ];
  const account: MenuItem[] = [
    { icon: '🪪', label: 'بطاقتي ورمز QR', onPress: () => { setMenuOpen(false); setQrModal(true); } },
    { icon: '🔑', label: 'تغيير كلمة المرور', onPress: () => { setMenuOpen(false); setPwModal(true); } },
    { icon: '🏫', label: 'عن الكلية والجامعة', onPress: () => { setMenuOpen(false); router.push('/about'); } },
    { icon: '🔄', label: 'تحديث البيانات', onPress: () => { setMenuOpen(false); fetchAll(); } },
    { icon: '🔐', label: 'العودة إلى واجهة تسجيل الدخول', onPress: logout },
  ];
  const MenuSection = ({ title, items }: { title: string; items: MenuItem[] }) => items.length === 0 ? null : (
    <View>
      <Text style={st.menuSection}>{title}</Text>
      {items.map((it, i) => (
        <TouchableOpacity key={i} style={[st.menuItem, it.active && st.menuItemOn]} onPress={it.onPress}>
          <Text style={{ fontSize: 17 }}>{it.icon}</Text>
          <Text style={[st.menuTxt, it.active && { color: '#fff' }]}>{it.label}</Text>
          {it.badge !== undefined ? <View style={[st.menuBadge, it.active && { backgroundColor: '#ffffff33' }]}><Text style={[st.menuBadgeTxt, it.active && { color: '#fff' }]}>{it.badge}</Text></View> : null}
        </TouchableOpacity>
      ))}
    </View>
  );

  /* ---------- عرض الكتب بأسلوب مكتبة نور ---------- */
  const contentW = Math.min(width, 1100) - 32;
  const cols = width >= 1200 ? 5 : width >= 900 ? 4 : width >= 620 ? 3 : 2;
  const gap = 12;
  const cardW = Math.floor((contentW - gap * (cols - 1)) / cols);
  const coverH = Math.round(cardW * 1.42);

  const BookTile = ({ b }: { b: any }) => (
    <Pressable onPress={() => setDetailBook(b)} style={({ pressed }: any) => [{ width: cardW }, pressed && { opacity: 0.85 }]}>
      <View style={[st.coverFrame, { height: coverH }]}>
        {b.image_url ? <Image source={{ uri: resolveUrl(b.image_url) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 8, backgroundColor: S.beige2 }}>
            <Text style={{ fontSize: 30 }}>📘</Text>
            <Text style={{ fontSize: 11, fontWeight: '800', color: S.goldDark, textAlign: 'center', marginTop: 4 }} numberOfLines={4}>{b.Title}</Text>
          </View>
        )}
        {!b.IsApproved ? <View style={st.ribbon}><Text style={st.ribbonTxt}>بانتظار الموافقة</Text></View> : null}
        {b.is_available === false ? <View style={[st.ribbon, { top: 30 }]}><Text style={st.ribbonTxt}>غير متاح</Text></View> : null}
        <View style={st.dlDot}><Text style={st.dlDotTxt}>⬇ {b.DownloadsCount || 0}</Text></View>
      </View>
      <Text style={st.tileTitle} numberOfLines={2}>{b.Title}</Text>
      <Text style={st.tileAuthor} numberOfLines={1}>{b.Author || b.CategoryName || b.Department || ' '}</Text>
      <Text style={st.tileDate} numberOfLines={1}>📅 {b.PublicationDate || b.PublicationYear || 'تاريخ الإصدار غير محدد'}</Text>
    </Pressable>
  );

  const SectionHead = ({ title, actionLabel, onAction }: any) => (
    <View style={st.sectionHead}>
      <Text style={st.sectionTitle}>{title}</Text>
      {actionLabel ? <GBtn label={actionLabel} onPress={onAction} small /> : null}
    </View>
  );
  const Empty = ({ text }: { text: string }) => (<View style={st.empty}><Text style={{ fontSize: 34 }}>🗂️</Text><Text style={{ color: S.muted, marginTop: 6 }}>{text}</Text></View>);

  const Row = ({ icon, image, title, lines, actions }: any) => (
    <View style={st.rowCard}>
      {image ? <Image source={{ uri: image }} style={st.rowThumb} resizeMode="cover" /> : <View style={[st.rowThumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: S.beige2 }]}><Text style={{ fontSize: 24 }}>{icon}</Text></View>}
      <View style={{ flex: 1, marginHorizontal: 10 }}>
        <Text style={st.rowTitle} numberOfLines={2}>{title}</Text>
        {lines.filter(Boolean).map((l: string, i: number) => <Text key={i} style={st.rowLine} numberOfLines={2}>{l}</Text>)}
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>{actions}</View>
      </View>
    </View>
  );

  /* ---------- الصفحات ---------- */
  const renderDashboard = () => (
    <>
      <View style={st.hero}>
        <Text style={st.heroTitle}>مرحباً {user?.name || 'بك'} 👋</Text>
        <Text style={st.heroSub}>واجهة الموظفين · مكتبة كلية العلوم - جامعة الزنتان</Text>
      </View>
      <View style={st.statsGrid}>
        <StatTile icon="📚" value={books.length} label="إجمالي الكتب" onPress={() => go('books')} />
        <StatTile icon="🎓" value={projects.length} label="مشاريع التخرج" onPress={() => go('projects')} />
        <StatTile icon="🏛️" value={activities.length} label="الأنشطة" onPress={() => go('activities')} />
        <StatTile icon="⏳" value={pendingCount} label="طلبات معلقة" onPress={() => go('pending')} />
        {stats ? <StatTile icon="📥" value={Number(stats.downloads || 0).toLocaleString()} label="إجمالي التنزيلات" onPress={() => go('stats')} /> : null}
      </View>
      <View style={st.panel}>
        <SectionHead title="أحدث الكتب في المكتبة" actionLabel="عرض كل الكتب" onAction={() => go('books')} />
        {books.length ? <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 }}>{books.slice(-6).reverse().map(b => <BookTile key={`dash-${b.id}`} b={b} />)}</View> : <Empty text="لا توجد كتب مسجلة حالياً" />}
      </View>
      <View style={st.panel}>
        <SectionHead title="الكلية وأقسامها" />
        <Text style={st.rowLine}>يمكنك التعرف على الكلية والجامعة أو استعراض الأقسام العلمية مباشرة من هنا.</Text>
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 10 }}>
          <GBtn kind="gold" label="🏫 عن الكلية والجامعة" onPress={() => router.push('/about')} />
          <GBtn kind="beige" label="🎓 عرض أقسام الكلية" onPress={() => go('departments')} />
        </View>
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {COLLEGE_DEPARTMENTS.slice(0, 6).map((name, i) => (
            <Pressable key={name} onPress={() => go('departments')} style={st.departmentMiniChip}>
              <Text style={st.departmentMiniText}>{name}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      {quick.length ? (
        <View style={st.panel}>
          <Text style={st.panelTitle}>إجراءات سريعة</Text>
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8 }}>
            {quick.map((it, i) => <GBtn key={i} kind={i === 0 ? 'gold' : 'beige'} label={`${it.icon} ${it.label}`} onPress={it.onPress} />)}
          </View>
        </View>
      ) : (
        <View style={st.panel}><Text style={st.rowLine}>صلاحياتك الحالية للعرض فقط. للحصول على صلاحيات الإضافة والتعديل تواصل مع مدير النظام.</Text></View>
      )}
    </>
  );

  const renderBooks = () => {
    const list = books.filter(b => match(b.Title, b.Author, b.ISBN, b.Department, b.CategoryName));
    return (
      <>
        <SectionHead title={`الكتب (${list.length})`} actionLabel={can('books.add') ? '+ إضافة كتاب' : undefined} onAction={() => openBookForm()} />
        {list.length === 0 ? <Empty text="لا توجد كتب مطابقة" /> : (
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap }}>
            {list.slice(0, 120).map(b => <BookTile key={b.id} b={b} />)}
          </View>
        )}
        {list.length > 120 ? <Text style={[st.rowLine, { textAlign: 'center', marginTop: 12 }]}>يُعرض أول 120 كتاباً، استخدم البحث لتضييق النتائج.</Text> : null}
      </>
    );
  };

  const renderProjects = () => {
    const list = projects.filter(p => match(p.Title, p.Students, p.Supervisor, p.Department, p.Year));
    return (
      <>
        <SectionHead title={`مشاريع التخرج (${list.length})`} actionLabel={can('projects.add') ? '+ إضافة مشروع' : undefined} onAction={() => openProjForm()} />
        {list.length === 0 ? <Empty text="لا توجد مشاريع" /> : list.map(p => (
          <Row key={p.id} icon="🎓" image={p.image_url ? resolveUrl(p.image_url) : undefined} title={pick(p, 'Title')}
            lines={[pick(p, 'Department'), pick(p, 'Students') && `الطلبة: ${pick(p, 'Students')}`,
              [pick(p, 'Supervisor') && `المشرف: ${pick(p, 'Supervisor')}`, pick(p, 'Year') && `السنة: ${pick(p, 'Year')}`].filter(Boolean).join('  •  '),
              !p.IsApproved ? '⏳ بانتظار الموافقة' : '']}
            actions={[
              <GBtn key="r" small label="📖 قراءة" onPress={() => openFile(p.pdf_url, pick(p, 'Title'))} />,
              can('uploads.approve') && !p.IsApproved ? <GBtn key="a" small kind="beige" label="✔ قبول" onPress={() => approve('project', p.id)} /> : null,
              can('projects.edit') ? <GBtn key="e" small kind="beige" label="✏️ تعديل" onPress={() => openProjForm(p)} /> : null,
              can('items.delete') ? <GBtn key="x" small kind="white" label="🗑️ حذف" onPress={() => deleteItem('project', p.id, pick(p, 'Title'))} /> : null,
            ]} />
        ))}
      </>
    );
  };

  const fmtDate = (d: any) => { try { return new Date(d).toLocaleDateString('ar'); } catch (e) { return ''; } };
  const renderActivities = () => {
    const list = activities.filter(a => match(a.Title, a.Description));
    return (
      <>
        <SectionHead title={`الأنشطة (${list.length})`} actionLabel={can('activities.manage') ? '+ إضافة نشاط' : undefined} onAction={openActForm} />
        {list.length === 0 ? <Empty text="لا توجد أنشطة" /> : list.map(a => (
          <Row key={a.id} icon="🏛️" image={a.image_url ? resolveUrl(a.image_url) : undefined} title={a.Title}
            lines={[fmtDate(a.ActivityDate), a.Department, a.Description]}
            actions={[can('activities.manage') ? <GBtn key="x" small kind="white" label="🗑️ حذف" onPress={() => deleteActivity(a)} /> : null]} />
        ))}
      </>
    );
  };

  const renderCategories = () => {
    const list = categories.filter(c => match(c.Name));
    return (
      <>
        <SectionHead title={`أقسام الكلية والمكتبة (${list.length})`} actionLabel={can('categories.manage') ? '+ إضافة قسم' : undefined} onAction={() => openCatForm()} />
        {list.length === 0 ? <Empty text="لا توجد أقسام" /> : (
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 14 }}>
            {list.map(c => (
              <View key={c.id} style={st.categoryCard}>
                {c.image_url ? <Image source={{ uri: resolveUrl(c.image_url) }} style={st.categoryImage} resizeMode="cover" /> : <View style={[st.categoryImage, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ fontSize: 34 }}>🗂️</Text></View>}
                <Text style={st.rowTitle} numberOfLines={2}>{c.Name}</Text>
                <Text style={st.rowLine}>عدد الكتب: {c.books_count || 0}</Text>
                {can('categories.manage') ? (
                  <View style={{ flexDirection: 'row-reverse', gap: 6, marginTop: 8 }}>
                    <GBtn small kind="beige" label="✏️ تعديل" onPress={() => openCatForm(c)} />
                    <GBtn small kind="white" label="🗑️ حذف" onPress={() => deleteCategory(c)} />
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        )}
      </>
    );
  };

  const renderDepartments = () => {
    const list = COLLEGE_DEPARTMENTS.filter(name => match(name));
    return (
      <>
        <SectionHead title={`أقسام الكلية (${list.length})`} />
        <View style={st.departmentIntro}>
          <Text style={st.departmentIntroTitle}>أقسام كلية العلوم</Text>
          <Text style={st.departmentIntroText}>استعرض الأقسام والتخصصات العلمية المتاحة ضمن واجهة الموظف.</Text>
        </View>
        {list.length === 0 ? <Empty text="لا توجد أقسام مطابقة للبحث" /> : (
          <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 }}>
            {list.map((name, index) => (
              <View key={`${name}-${index}`} style={st.departmentCard}>
                <View style={st.departmentIcon}><Text style={{ fontSize: 25 }}>🎓</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={st.departmentName}>{name}</Text>
                  <Text style={st.departmentHint}>قسم أكاديمي</Text>
                </View>
              </View>
            ))}
          </View>
        )}
      </>
    );
  };

  const renderPending = () => {
    const nothing = (!can('uploads.approve') || pendingBooks.length + pendingProjects.length === 0) && (!can('participation.review') || pendingReq.length === 0);
    return (
      <>
        <SectionHead title={`الطلبات المعلقة (${pendingCount})`} />
        {nothing ? <Empty text="لا توجد طلبات معلقة 🎉" /> : null}
        {can('uploads.approve') ? pendingBooks.map(b => (
          <Row key={`b${b.id}`} icon="📚" image={b.image_url ? resolveUrl(b.image_url) : undefined} title={pick(b, 'Title')} lines={[`كتاب مرفوع من طالب · ${pick(b, 'Author')}`]}
            actions={[
              <GBtn key="r" small label="📖 معاينة" onPress={() => openFile(b.pdf_url, pick(b, 'Title'))} />,
              <GBtn key="a" small kind="beige" label="✔ قبول ونشر" onPress={() => approve('book', b.id)} />,
              can('items.delete') ? <GBtn key="x" small kind="white" label="✖ رفض" onPress={() => deleteItem('book', b.id, pick(b, 'Title'))} /> : null,
            ]} />
        )) : null}
        {can('uploads.approve') ? pendingProjects.map(p => (
          <Row key={`p${p.id}`} icon="🎓" image={p.image_url ? resolveUrl(p.image_url) : undefined} title={pick(p, 'Title')} lines={[`مشروع مرفوع من طالب · ${pick(p, 'Students')}`]}
            actions={[
              <GBtn key="r" small label="📖 معاينة" onPress={() => openFile(p.pdf_url, pick(p, 'Title'))} />,
              <GBtn key="a" small kind="beige" label="✔ قبول ونشر" onPress={() => approve('project', p.id)} />,
              can('items.delete') ? <GBtn key="x" small kind="white" label="✖ رفض" onPress={() => deleteItem('project', p.id, pick(p, 'Title'))} /> : null,
            ]} />
        )) : null}
        {can('participation.review') ? pendingReq.map(r => (
          <Row key={`r${r.id}`} icon="🏛️" image={r.image_url ? resolveUrl(r.image_url) : undefined} title={`${r.FullName} · ${r.ActivityTitle || 'نشاط'}`}
            lines={[r.Talent && `الموهبة: ${r.Talent}`, r.Participation]}
            actions={[
              <GBtn key="a" small label="✔ قبول" onPress={() => reviewRequest(r.id, 'Approved')} />,
              <GBtn key="x" small kind="white" label="✖ رفض" onPress={() => reviewRequest(r.id, 'Rejected')} />,
            ]} />
        )) : null}
      </>
    );
  };

  const renderStats = () => {
    const byDept: any[] = stats?.by_department || [];
    const max = Math.max(1, ...byDept.map(d => Number(d.downloads) || 0));
    return (
      <>
        <SectionHead title="الإحصائيات" />
        <View style={st.statsGrid}>
          <StatTile icon="📚" value={stats?.books ?? books.length} label="كتب منشورة" />
          <StatTile icon="🎓" value={stats?.projects ?? projects.length} label="مشاريع منشورة" />
          <StatTile icon="📥" value={Number(stats?.downloads || 0).toLocaleString()} label="إجمالي التنزيلات" />
        </View>
        <View style={st.panel}>
          <Text style={st.panelTitle}>التنزيلات بحسب القسم</Text>
          {byDept.length === 0 ? <Text style={st.rowLine}>لا توجد بيانات بعد</Text> : byDept.slice(0, 12).map((d, i) => (
            <View key={i} style={{ marginBottom: 10 }}>
              <View style={{ flexDirection: 'row-reverse', justifyContent: 'space-between' }}>
                <Text style={st.rowTitle}>{d.department}</Text>
                <Text style={st.rowLine}>{d.books} كتاب · {Number(d.downloads).toLocaleString()} تنزيل</Text>
              </View>
              <View style={st.barBg}><View style={[st.barFill, { width: `${Math.max(3, (Number(d.downloads) / max) * 100)}%` }]} /></View>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row-reverse', gap: 8, flexWrap: 'wrap' }}>
          <GBtn kind="beige" label="⬇ تقرير الكتب (Excel)" onPress={() => Linking.openURL(`${API_BASE_URL}/admin/export/books.xlsx?token=${encodeURIComponent(TOKEN)}`)} />
          <GBtn kind="white" label="🖨️ تقرير الكتب (طباعة / PDF)" onPress={() => Linking.openURL(`${API_BASE_URL}/admin/export/books.html?token=${encodeURIComponent(TOKEN)}`)} />
        </View>
      </>
    );
  };

  const content = { dashboard: renderDashboard, books: renderBooks, projects: renderProjects, activities: renderActivities, categories: renderCategories, departments: renderDepartments, pending: renderPending, stats: renderStats }[nav]();

  if (loading) {
    return <SafeAreaView style={[st.container, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator size="large" color={S.gold} /></SafeAreaView>;
  }

  const dBook = detailBook;
  return (
    <SafeAreaView style={st.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* الشريط العلوي: الشعار + البحث + زر الملف الشخصي (يفتح القائمة الواحدة) */}
      <View style={st.topbar}>
        <TouchableOpacity style={st.profileBtn} onPress={() => setMenuOpen(!menuOpen)}>
          <View style={[st.avatar, { overflow: 'hidden' }]}>{user?.avatar_url ? <Image source={{ uri: resolveUrl(user.avatar_url) }} style={{ width: 36, height: 36, borderRadius: 18 }} /> : <Text style={{ color: '#fff', fontWeight: '900' }}>{user?.name?.[0] || 'م'}</Text>}</View>
          {width >= 640 ? <Text style={st.profileName} numberOfLines={1}>{user?.name || 'الموظف'}</Text> : null}
          <Text style={{ color: S.goldDark, fontSize: 12 }}>{menuOpen ? '▲' : '▼'}</Text>
        </TouchableOpacity>
        <View style={st.searchBox}>
          <TextInput style={st.searchInput} value={search} onChangeText={(v) => { setSearch(v); if (v && nav === 'dashboard') setNav('books'); }}
            placeholder="ابحث عن كتاب، مشروع، نشاط..." placeholderTextColor="#B9AB88" />
          <Text>🔍</Text>
        </View>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Change language" onPress={toggleLanguage} style={st.languageButton}>
          <Text style={st.languageButtonText}>🌐 {language === 'ar' ? 'English' : 'عربي'}</Text>
        </TouchableOpacity>
        <Text style={st.brand} numberOfLines={1}>{width >= 560 ? 'مكتبة كلية العلوم' : '📚'}</Text>
      </View>

      {menuOpen ? (
        <>
          <Pressable style={[StyleSheet.absoluteFill as any, { zIndex: 40 }]} onPress={() => setMenuOpen(false)} />
          <View style={st.menu}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={st.menuHead}>
                <Pressable onPress={changeStaffAvatar} style={[st.avatar, { width: 54, height: 54, borderRadius: 27, overflow: 'hidden' }]}>{user?.avatar_url ? <Image source={{ uri: resolveUrl(user.avatar_url) }} style={{ width: 54, height: 54, borderRadius: 27 }} /> : <Text style={{ color: '#fff', fontWeight: '900', fontSize: 22 }}>{user?.name?.[0] || 'م'}</Text>}</Pressable>
                <Text style={st.menuName} numberOfLines={1}>{user?.name}</Text>
                <Text style={st.menuMail} numberOfLines={1}>{user?.email}</Text>
                <View style={st.rolePill}><Text style={st.rolePillTxt}>📚 أمين مكتبة</Text></View>
              </View>
              <MenuSection title="الصفحات" items={pages} />
              <MenuSection title="إضافة وإدارة" items={quick} />
              <MenuSection title="حسابي" items={account} />
              <TouchableOpacity style={st.logoutRow} onPress={logout}>
                <Text style={{ fontSize: 17 }}>🚪</Text><Text style={[st.menuTxt, { color: S.goldDark }]}>تسجيل الخروج</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </>
      ) : null}

      <View style={{ flex: 1, flexDirection: 'row-reverse' }}>
        {width >= 900 ? <View style={{ width: 220, margin: 12, padding: 12, backgroundColor: '#FFFDF5', borderWidth: 1, borderColor: S.border, borderRadius: 18, gap: 7 }}>
          <Text style={{ color: S.goldDark, fontWeight: '900', fontSize: 16, textAlign: 'right' }}>Staff dashboard / لوحة الموظف</Text>
          {pages.map(item => <TouchableOpacity key={item.label} onPress={item.onPress} style={{ flexDirection: 'row-reverse', alignItems: 'center', padding: 10, borderRadius: 11, backgroundColor: item.active ? S.beige : '#FFFFFF' }}><Text style={{ marginLeft: 8 }}>{item.icon}</Text><Text style={{ flex: 1, textAlign: 'right', color: S.goldDark, fontWeight: '800' }}>{item.label}</Text>{item.badge !== undefined ? <Text style={{ color: S.muted, fontSize: 11 }}>{item.badge}</Text> : null}</TouchableOpacity>)}
        </View> : null}
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 60 }} showsVerticalScrollIndicator={false}>
        {nav !== 'dashboard' ? <TouchableOpacity onPress={() => go('dashboard')} style={{ alignSelf: 'flex-end', marginBottom: 10, backgroundColor: '#FFF3D1', borderWidth: 1, borderColor: S.gold, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10 }}><Text style={{ color: S.goldDark, fontWeight: '900' }}>↩ العودة إلى لوحة الموظف</Text></TouchableOpacity> : null}
        <View style={{ width: '100%', maxWidth: 1100, alignSelf: 'center' }}>{content}</View>
      </ScrollView>
      </View>

      {/* تفاصيل الكتاب */}
      <Modal visible={!!dBook} transparent animationType="fade" onRequestClose={() => setDetailBook(null)}>
        <View style={st.overlay}>
          {dBook ? (
            <View style={st.modalBox}>
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ flexDirection: 'row-reverse', gap: 14 }}>
                  <View style={[st.coverFrame, { width: 120, height: 170 }]}>
                    {dBook.image_url ? <Image source={{ uri: resolveUrl(dBook.image_url) }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: S.beige2 }}><Text style={{ fontSize: 36 }}>📘</Text></View>}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={st.modalTitle}>{dBook.Title}</Text>
                    <Text style={st.rowLine}>{dBook.Author || '—'}</Text>
                    <Text style={st.rowLine}>📅 تاريخ الإصدار: {dBook.PublicationDate || dBook.PublicationYear || 'غير محدد'}</Text>
                    <Text style={st.rowLine}>{[dBook.Department, dBook.CategoryName].filter(Boolean).join('  •  ')}</Text>
                    <Text style={st.rowLine}>⬇ {dBook.DownloadsCount || 0} تنزيل</Text>
                    <Text style={st.rowLine}>{dBook.IsApproved ? '✔ منشور' : '⏳ بانتظار الموافقة'}{dBook.pdf_url ? '' : ' · بدون ملف'}</Text>
                    {dBook.ISBN ? <Text style={st.rowLine}>ISBN: {dBook.ISBN}</Text> : null}
                  </View>
                </View>
                <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, marginTop: 16 }}>
                  <GBtn label="📖 قراءة" onPress={() => openFile(dBook.pdf_url, dBook.Title)} />
                  {can('uploads.approve') && !dBook.IsApproved ? <GBtn kind="beige" label="✔ قبول ونشر" onPress={() => approve('book', dBook.id)} /> : null}
                  {can('books.edit') ? <GBtn kind="beige" label="✏️ تعديل" onPress={() => openBookForm(dBook)} /> : null}
                  {can('items.delete') ? <GBtn kind="white" label="🗑️ حذف" onPress={() => deleteItem('book', dBook.id, dBook.Title)} /> : null}
                  <GBtn kind="white" label="إغلاق" onPress={() => setDetailBook(null)} />
                </View>
              </ScrollView>
            </View>
          ) : null}
        </View>
      </Modal>

      {/* نموذج الكتاب */}
      <ModalBox visible={bookModal} onClose={() => setBookModal(false)} title={editingBookId ? '✏️ تعديل الكتاب' : '➕ إضافة كتاب'}>
        <Field label="عنوان الكتاب *" value={bTitle} onChangeText={setBTitle} />
        <Field label="المؤلف" value={bAuthor} onChangeText={setBAuthor} />
        <Field label="ISBN (اختياري)" value={bIsbn} onChangeText={setBIsbn} />
        <Text style={st.label}>سنة النشر *</Text>
        <Chips items={Array.from({ length: new Date().getFullYear() - 1950 + 1 }, (_, i) => String(new Date().getFullYear() - i)).map(y => ({ k: y, label: y }))} selected={String(bIssueDate).slice(0,4)} onSelect={(y: string) => setBIssueDate(y + '-01-01')} />
        
        <Text style={st.label}>أقسام المكتبة</Text>
        <Chips items={[{ k: null, label: 'بدون' }, ...categories.map(c => ({ k: c.id, label: c.Name }))]} selected={bCat} onSelect={setBCat} />
        <View style={st.fileBox}>
          <GBtn kind="beige" small label={bFile ? '📄 تغيير الملف' : '📄 اختيار ملف الكتاب (PDF)'} onPress={() => pickDoc(setBFile)} />
          <Text style={st.rowLine}>{bFile ? bFile.name : (editingBookId ? 'اتركه فارغاً للإبقاء على الملف الحالي' : 'لم يُختر ملف')}</Text>
        </View>
        <View style={st.fileBox}>
          <GBtn kind="beige" small label={bImage ? '🖼️ تغيير الغلاف' : '🖼️ صورة غلاف (اختياري)'} onPress={() => pickImg(setBImage)} />
          <Text style={st.rowLine}>{bImage ? 'تم اختيار صورة الغلاف' : 'إن لم تختر صورة، يُؤخذ الغلاف تلقائياً من أول صفحة في ملف PDF'}</Text>
        </View>
        <View style={{ flexDirection: 'row-reverse', gap: 8, marginBottom: 10 }}>
          <GBtn small kind={bAvail ? 'gold' : 'white'} label="✔ متاح" onPress={() => setBAvail(true)} style={{ flex: 1 }} />
          <GBtn small kind={!bAvail ? 'gold' : 'white'} label="⛔ غير متاح" onPress={() => setBAvail(false)} style={{ flex: 1 }} />
        </View>
        {!bAvail ? <Field label="سبب عدم التوفر (يظهر للطالب)" value={bNote} onChangeText={setBNote} /> : null}
        <GBtn label={saving ? 'جاري الحفظ...' : 'حفظ'} onPress={saving ? undefined : saveBook} disabled={saving} />
      </ModalBox>

      {/* نموذج المشروع */}
      <ModalBox visible={projModal} onClose={() => setProjModal(false)} title={editingProjId ? '✏️ تعديل المشروع' : '➕ إضافة مشروع تخرج'}>
        <Field label="عنوان المشروع *" value={pTitle} onChangeText={setPTitle} />
        <Field label="الطلبة" value={pStudents} onChangeText={setPStudents} />
        <Field label="المشرف" value={pSupervisor} onChangeText={setPSupervisor} />
        <Text style={st.label}>سنة المشروع *</Text>
        <Chips items={Array.from({ length: new Date().getFullYear() - 1950 + 1 }, (_, i) => String(new Date().getFullYear() - i)).map(y => ({ k: y, label: y }))} selected={pYear} onSelect={setPYear} />
        <Text style={st.label}>القسم</Text>
        <Chips items={DEPARTMENTS.map(d => ({ k: d, label: d }))} selected={pDept} onSelect={setPDept} />
        <View style={st.fileBox}>
          <GBtn kind="beige" small label={pFile ? '📄 تغيير الملف' : '📄 ملف المشروع (PDF)'} onPress={() => pickDoc(setPFile)} />
          <Text style={st.rowLine}>{pFile ? pFile.name : (editingProjId ? 'اتركه فارغاً للإبقاء على الملف الحالي' : 'لم يُختر ملف')}</Text>
        </View>
        <View style={st.fileBox}>
          <GBtn kind="beige" small label={pImage ? '🖼️ تغيير الصورة' : '🖼️ صورة (اختياري)'} onPress={() => pickImg(setPImage)} />
        </View>
        <GBtn label={saving ? 'جاري الحفظ...' : 'حفظ'} onPress={saving ? undefined : saveProject} disabled={saving} />
      </ModalBox>

      {/* نموذج النشاط */}
      <ModalBox visible={actModal} onClose={() => setActModal(false)} title="➕ إضافة نشاط">
        <Field label="عنوان النشاط *" value={aTitle} onChangeText={setATitle} />
        <Field label="الوصف" value={aDesc} onChangeText={setADesc} multiline />
        <Field label="التاريخ (YYYY-MM-DD)" value={aDate} onChangeText={setADate} />
        <Field label="القسم (اختياري)" value={aDept} onChangeText={setADept} />
        <View style={st.fileBox}><GBtn kind="beige" small label={aImage ? '🖼️ تغيير الصورة' : '🖼️ صورة (اختياري)'} onPress={() => pickImg(setAImage)} /></View>
        <GBtn label={saving ? 'جاري النشر...' : 'نشر'} onPress={saving ? undefined : saveActivity} disabled={saving} />
      </ModalBox>

      {/* نموذج القسم */}
      <ModalBox visible={catModal} onClose={() => setCatModal(false)} title={editingCatId ? '✏️ تعديل القسم' : '➕ إضافة قسم'}>
        <Field label="اسم القسم *" value={cName} onChangeText={setCName} />
        <View style={st.fileBox}><GBtn kind="beige" small label={cImage ? '🖼️ تغيير الصورة' : '🖼️ صورة (اختياري)'} onPress={() => pickImg(setCImage)} /></View>
        <GBtn label={saving ? 'جاري الحفظ...' : 'حفظ'} onPress={saving ? undefined : saveCategory} disabled={saving} />
      </ModalBox>

      {/* كلمة المرور */}
      <ModalBox visible={pwModal} onClose={closePw} title="🔑 تغيير كلمة المرور">
        {pwStep === 1 ? (
          <>
            <Text style={[st.rowLine, { marginBottom: 12 }]}>للحماية، سنرسل كود تحقق من 6 أرقام إلى بريدك ({user?.email}).</Text>
            <GBtn label={pwBusy ? '...' : 'إرسال الكود'} onPress={pwBusy ? undefined : sendPwCode} disabled={pwBusy} />
          </>
        ) : (
          <>
            <Field label="كود التحقق" value={pwCode} onChangeText={setPwCode} keyboardType="numeric" />
            <Field label="كلمة المرور الجديدة (8 أحرف على الأقل)" value={pwNew} onChangeText={setPwNew} secure />
            <Field label="تأكيد كلمة المرور" value={pwConf} onChangeText={setPwConf} secure />
            <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
              <GBtn label={pwBusy ? '...' : 'حفظ'} onPress={pwBusy ? undefined : savePw} disabled={pwBusy} style={{ flex: 1 }} />
              <GBtn kind="white" label="رجوع" onPress={() => setPwStep(1)} style={{ flex: 1 }} />
            </View>
          </>
        )}
      </ModalBox>

      {/* بطاقتي */}
      <ModalBox visible={qrModal} onClose={() => setQrModal(false)} title="🪪 بطاقتي">
        <View style={{ alignItems: 'center', padding: 8 }}>
          <View style={st.qrFrame}>{myQr ? <QRCode value={myQr} size={210} color="#8A6A2A" /> : <ActivityIndicator color={S.gold} />}</View>
          <Text style={[st.menuName, { marginTop: 12 }]}>{user?.name}</Text>
          <Text style={st.menuMail}>{user?.email}</Text>
          <View style={st.rolePill}><Text style={st.rolePillTxt}>📚 أمين مكتبة</Text></View>
        </View>
        <GBtn kind="beige" label="إغلاق" onPress={() => setQrModal(false)} />
      </ModalBox>

      {/* قارئ الملفات (ويب) */}
      <Modal visible={viewer !== null} animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={{ flex: 1, backgroundColor: '#2B2415' }}>
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, padding: 10, backgroundColor: S.beige }}>
            <Text style={[st.modalTitle, { flex: 1, marginBottom: 0 }]} numberOfLines={1}>{viewer?.title}</Text>
            <GBtn small label="↗ فتح في تبويب" onPress={() => viewer && Linking.openURL(viewer.url)} />
            <GBtn small kind="white" label="✕ إغلاق" onPress={() => setViewer(null)} />
          </View>
          {viewer && Platform.OS === 'web' ? React.createElement('iframe', { src: viewer.url, style: { flex: 1, width: '100%', border: 'none', background: '#fff' } }) : null}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: S.bg },
  topbar: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: S.border, zIndex: 20 },
  brand: { fontSize: 16, fontWeight: '900', color: S.goldDark },
  searchBox: { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: S.beige, borderRadius: 14, borderWidth: 1, borderColor: S.border, paddingHorizontal: 12 },
  searchInput: { flex: 1, textAlign: 'right', paddingVertical: 9, fontSize: 14, color: S.text },
  profileBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: S.beige, borderWidth: 1, borderColor: S.gold, borderRadius: 24, paddingVertical: 4, paddingHorizontal: 6 },
  profileName: { color: S.goldDark, fontWeight: '800', maxWidth: 120 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: S.gold, alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', top: 62, right: 12, width: 320, maxWidth: '92%', maxHeight: '82%', backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: S.border, paddingBottom: 6, zIndex: 50, elevation: 12, shadowColor: '#8A6A2A', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  menuHead: { alignItems: 'center', padding: 20, backgroundColor: '#F7EED9', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomWidth: 1, borderBottomColor: S.border },
  menuName: { fontSize: 16, fontWeight: '900', color: S.goldDark, marginTop: 8 },
  menuMail: { fontSize: 12, color: S.muted, marginTop: 2 },
  rolePill: { marginTop: 8, backgroundColor: '#FFFFFF', borderColor: S.gold, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 3 },
  rolePillTxt: { color: S.goldDark, fontWeight: '800', fontSize: 12 },
  menuSection: { fontSize: 12, fontWeight: '900', color: S.muted, textAlign: 'right', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  menuItem: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, marginHorizontal: 10, marginVertical: 2, paddingVertical: 13, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  menuItemOn: { backgroundColor: S.gold, borderColor: S.goldDark },
  menuTxt: { flex: 1, textAlign: 'right', fontWeight: '700', fontSize: 14, color: S.text },
  menuBadge: { minWidth: 26, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10, backgroundColor: S.beige2, alignItems: 'center' },
  menuBadgeTxt: { fontSize: 11, fontWeight: '900', color: S.goldDark },
  logoutRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, margin: 10, marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: '#FFF3E8', borderWidth: 1, borderColor: '#E8C6A8' },
  hero: { backgroundColor: S.gold, borderRadius: 20, padding: 20, marginBottom: 14 },
  heroTitle: { color: '#fff', fontSize: 22, fontWeight: '900', textAlign: 'right' },
  heroSub: { color: '#FFF3D1', marginTop: 4, textAlign: 'right' },
  statsGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  stat: { flexGrow: 1, flexBasis: 150, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: S.border, padding: 14, alignItems: 'center' },
  statNum: { fontSize: 24, fontWeight: '900', color: S.goldDark, marginTop: 4 },
  statLabel: { fontSize: 13, color: S.muted, fontWeight: '700' },
  panel: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: S.border, padding: 14, marginBottom: 14 },
  panelTitle: { fontSize: 16, fontWeight: '900', color: S.goldDark, textAlign: 'right', marginBottom: 10 },
  sectionHead: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: S.goldDark, textAlign: 'right' },
  empty: { alignItems: 'center', padding: 30, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: S.border },
  rowCard: { flexDirection: 'row-reverse', backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: S.border, padding: 10, marginBottom: 10 },
  categoryCard: { width: 190, maxWidth: '48%', backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: S.border, padding: 10, alignItems: 'center' },
  categoryImage: { width: '100%', height: 126, borderRadius: 13, backgroundColor: S.beige2, marginBottom: 8 },
  departmentIntro: { backgroundColor: '#F7EED9', borderRadius: 18, borderWidth: 1, borderColor: S.border, padding: 16, marginBottom: 14 },
  departmentIntroTitle: { color: S.goldDark, fontSize: 18, fontWeight: '900', textAlign: 'right' },
  departmentIntroText: { color: S.muted, fontSize: 13, textAlign: 'right', marginTop: 5, lineHeight: 21 },
  departmentCard: { width: 250, maxWidth: '100%', flexGrow: 1, flexBasis: 220, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, padding: 14, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: S.border },
  departmentIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: S.beige, borderWidth: 1, borderColor: S.border, alignItems: 'center', justifyContent: 'center' },
  departmentName: { color: S.goldDark, fontSize: 14, fontWeight: '900', textAlign: 'right' },
  departmentHint: { color: S.muted, fontSize: 11, textAlign: 'right', marginTop: 4 },
  departmentMiniChip: { backgroundColor: S.beige, borderColor: S.border, borderWidth: 1, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 8 },
  departmentMiniText: { color: S.goldDark, fontSize: 12, fontWeight: '800', textAlign: 'right' },
  rowThumb: { width: 70, height: 92, borderRadius: 10, backgroundColor: S.beige2 },
  rowTitle: { fontSize: 15, fontWeight: '900', color: S.goldDark, textAlign: 'right' },
  rowLine: { fontSize: 13, color: S.muted, textAlign: 'right', marginTop: 2 },
  coverFrame: { borderRadius: 8, overflow: 'hidden', backgroundColor: S.beige2, borderWidth: 1, borderColor: S.border, shadowColor: '#5A4824', shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  ribbon: { position: 'absolute', top: 6, left: 0, backgroundColor: S.goldDark, paddingHorizontal: 8, paddingVertical: 2, borderTopRightRadius: 8, borderBottomRightRadius: 8 },
  ribbonTxt: { color: '#fff', fontSize: 10, fontWeight: '800' },
  dlDot: { position: 'absolute', bottom: 6, right: 6, backgroundColor: '#FFFFFFE6', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  dlDotTxt: { fontSize: 10, fontWeight: '800', color: S.goldDark },
  tileTitle: { fontSize: 13, fontWeight: '900', color: S.text, textAlign: 'center', marginTop: 8 },
  tileAuthor: { fontSize: 11, color: S.muted, textAlign: 'center', marginTop: 2 },
  tileDate: { fontSize: 10, color: S.goldDark, textAlign: 'center', marginTop: 3, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(90,72,36,0.45)', alignItems: 'center', justifyContent: 'center', padding: 14 },
  modalBox: { width: '100%', maxWidth: 560, maxHeight: '92%', backgroundColor: '#FFFDF5', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: S.border },
  modalTitle: { fontSize: 18, fontWeight: '900', color: S.goldDark, textAlign: 'right', marginBottom: 6 },
  closeX: { width: 32, height: 32, borderRadius: 16, backgroundColor: S.beige2, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 13, fontWeight: '800', color: S.goldDark, textAlign: 'right', marginBottom: 4 },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: S.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: S.text, textAlign: 'right' },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: S.beige, borderWidth: 1, borderColor: S.border },
  chipOn: { backgroundColor: S.gold, borderColor: S.goldDark },
  chipTxt: { fontSize: 12.5, fontWeight: '800', color: S.goldDark },
  fileBox: { marginBottom: 10, gap: 6, alignItems: 'flex-end' },
  barBg: { height: 8, borderRadius: 6, backgroundColor: S.beige2, marginTop: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 6, backgroundColor: S.gold },
  qrFrame: { padding: 12, backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 2, borderColor: S.gold },
  languageButton: { backgroundColor: '#FFF3D1', borderWidth: 1, borderColor: '#D4AF37', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8, marginHorizontal: 6 },
  languageButtonText: { color: '#6F5424', fontSize: 13, fontWeight: '900' },
});
