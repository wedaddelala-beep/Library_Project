import { SERVER_URL as SHARED_SERVER_URL, API_BASE_URL as SHARED_API_BASE_URL } from '../lib/server';
import { GOLD_ICONS } from '../components/icons';
import { Shell } from '../components/shell';
import LibraryScreen from './library';
import { AdminHome, NavIcon, StatsPage } from '../components/dashboards';
import { ProfilePage, ProjectsPage, SubmissionsPage } from '../components/pages';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  StyleSheet, View, ScrollView, TextInput, SafeAreaView,
  Alert, Modal, Linking, Platform, useWindowDimensions, ActivityIndicator, RefreshControl, Animated, Easing, GestureResponderEvent, StyleProp, ViewStyle, Image, Pressable
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { CameraView, Camera } from 'expo-camera';
import { Text, LuxSwitch } from '../lib/gold-ui';
import { Text as NativeText } from 'react-native';
import { SEM_ICONS, GoldIcon, QRCode, MemberCard, AuditPanel, StatsPanel } from '../lib/shared-panels';
import { HScroll, VScroll } from '../lib/Scroll-kit';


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
    style={(s: any) => [cxs.btn, { top }, rtl ? { left: 10 } : { right: 10 }, s.pressed && { transform: [{ scale: 0.88 }], opacity: 0.8 }, s.hovered && { backgroundColor: '#F6EFE2' }]}>
    <Text style={cxs.txt}>✕</Text>
  </Pressable>
);
const cxs = StyleSheet.create({
  btn: { position: 'absolute', zIndex: 50, width: 34, height: 34, borderRadius: 17, backgroundColor: '#FCF9F3', borderWidth: 1, borderColor: '#D4B46A', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 4, elevation: 4 },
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

const SPARK = ['#C9A961', '#E8DAB4', '#B18A4B', '#D9BE7C', '#FCF9F3', '#B89B52'];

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



/* ================= نهاية المكوّنات المدمجة ================= */

const API_BASE_URL = SHARED_API_BASE_URL;
const SERVER_URL = SHARED_SERVER_URL;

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

/* ===== اختيار التاريخ: يوم + شهر + سنة ===== */
const MONTHS_DMY = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

type DmyProps = { value?: string; onChange: (v: string) => void; minYear?: number; maxYear?: number };

const dmyPad = (n: number) => String(n).padStart(2, '0');
const dmyDaysIn = (y: number, m: number) => new Date(y, m, 0).getDate();

function DateDMY({ value, onChange, minYear = 1950, maxYear = new Date().getFullYear() }: DmyProps) {
  const now = new Date();
  const m0 = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  const y = m0 ? Number(m0[1]) : now.getFullYear();
  const mo = m0 ? Number(m0[2]) : 1;
  const d = m0 ? Number(m0[3]) : 1;
  const [open, setOpen] = useState<'d' | 'm' | 'y' | null>(null);

  const commit = (yy: number, mm: number, dd: number) => {
    const safeD = Math.min(dd, dmyDaysIn(yy, mm));
    onChange(`${yy}-${dmyPad(mm)}-${dmyPad(safeD)}`);
  };

  const years: number[] = [];
  for (let i = maxYear; i >= minYear; i--) years.push(i);
  const days = Array.from({ length: dmyDaysIn(y, mo) }, (_, i) => i + 1);

  const Box = ({ k, label, val }: { k: 'd' | 'm' | 'y'; label: string; val: string }) => (
    <View style={{ flex: k === 'm' ? 1.4 : 1 }}>
      <Text style={dmyStyles.lbl}>{label}</Text>
      <TouchableOpacity onPress={() => setOpen(open === k ? null : k)} style={[dmyStyles.box, open === k && dmyStyles.boxOn]}>
        <Text style={dmyStyles.boxTxt}>{val}</Text>
        <Text style={dmyStyles.caret}>{open === k ? '▲' : '▼'}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
        <Box k="d" label="اليوم" val={dmyPad(d)} />
        <Box k="m" label="الشهر" val={MONTHS_DMY[mo - 1]} />
        <Box k="y" label="السنة" val={String(y)} />
      </View>
      {open ? (
        <View style={dmyStyles.list}>
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator style={{ maxHeight: 170 }}
            contentContainerStyle={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, padding: 8 }}>
            {open === 'd' && days.map((n) => (
              <TouchableOpacity key={n} style={[dmyStyles.chip, n === d && dmyStyles.chipOn]} onPress={() => { commit(y, mo, n); setOpen(null); }}>
                <Text style={[dmyStyles.chipTxt, n === d && dmyStyles.chipTxtOn]}>{dmyPad(n)}</Text>
              </TouchableOpacity>
            ))}
            {open === 'm' && MONTHS_DMY.map((name, i) => (
              <TouchableOpacity key={name} style={[dmyStyles.chip, i + 1 === mo && dmyStyles.chipOn]} onPress={() => { commit(y, i + 1, d); setOpen(null); }}>
                <Text style={[dmyStyles.chipTxt, i + 1 === mo && dmyStyles.chipTxtOn]}>{name}</Text>
              </TouchableOpacity>
            ))}
            {open === 'y' && years.map((n) => (
              <TouchableOpacity key={n} style={[dmyStyles.chip, n === y && dmyStyles.chipOn]} onPress={() => { commit(n, mo, d); setOpen(null); }}>
                <Text style={[dmyStyles.chipTxt, n === y && dmyStyles.chipTxtOn]}>{n}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      ) : null}
    </View>
  );
}

const dmyStyles = StyleSheet.create({
  lbl: { fontSize: 13, fontWeight: '700', color: '#6B5D49', textAlign: 'right', marginBottom: 4 },
  box: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#FCF9F3', borderWidth: 1, borderColor: '#D4B46A', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 10 },
  boxOn: { backgroundColor: '#F6EFE2', borderColor: '#9C7638' },
  boxTxt: { fontSize: 15, fontWeight: '700', color: '#382D20' },
  caret: { fontSize: 10, color: '#9C7638' },
  list: { marginTop: 6, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D4B46A', borderRadius: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1, borderColor: '#E3CD9A', backgroundColor: '#FCF9F3' },
  chipOn: { backgroundColor: '#F1E5CC', borderColor: '#9C7638' },
  chipTxt: { fontSize: 14, fontWeight: '600', color: '#6B5D49' },
  chipTxtOn: { color: '#6B4E1E', fontWeight: '800' },
});


const C = {
  bg: '#FFFFFF', card: '#FCF9F3', border: '#D4B46A', soft: '#F6EFE2',
  primary: '#9C7638', dark: '#382D20', muted: '#6B5D49',
  green: '#A98236', red: '#9A6B2F', blue: '#9C7638', gold: '#B08A3F',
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
    rippleColor="rgba(177,138,75,0.25)"
    style={[styles.btn, small && styles.btnSmall, outline ? { borderColor: '#D4B46A', borderWidth: 1, backgroundColor: '#FFFFFF' } : { borderColor: '#D6B76D', borderWidth: 1, backgroundColor: '#F1E5CC' }]}>
    <Text style={[styles.btnTxt, small && { fontSize: 13 }, outline && color === C.red ? { color: '#8A5A22' } : null]}>{label}</Text>
  </PressFx>
);

// أيقونة عين مرسومة بالكود (بدون أي مكتبة خارجية)
const EyeIcon = ({ slashed, color = '#6B5D49', size = 26 }: { slashed: boolean; color?: string; size?: number }) => (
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
          placeholderTextColor="#A8997F" multiline={multiline} keyboardType={keyboardType}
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

// ======================= إدارة الموظفين + الصلاحيات + إعادة تعيين كلمة المرور (للمدير فقط) =======================
const sx = StyleSheet.create({
  card: { backgroundColor: '#FCF9F3', borderRadius: 16, borderWidth: 1, borderColor: '#D4B46A', padding: 14, marginBottom: 10 },
  title: { fontSize: 16, fontWeight: '900', color: '#765A28' },
  line: { fontSize: 13, color: '#6B5D49', marginTop: 2 },
  row: { flexWrap: 'wrap', gap: 6, marginTop: 10 },
  overlay: { flex: 1, backgroundColor: 'rgba(90,72,36,0.45)', alignItems: 'center', justifyContent: 'center', padding: 14 },
  box: { width: '100%', maxWidth: 440, maxHeight: '92%', backgroundColor: '#FCF9F3', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: '#D4B46A' },
  permRow: { alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#F1E4C8' },
  box2: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: '#B18A4B', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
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
            {m.avatar_url ? (
              <Image source={{ uri: resolvePdfUrl(m.avatar_url) }} style={{ width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: C.gold, backgroundColor: '#EBDDC0' }} resizeMode="cover" />
            ) : (
              <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 20, color: '#fff', fontWeight: '900' }}>{String(m.name || '؟').trim().charAt(0)}</Text>
              </View>
            )}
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
          <ScrollView style={{ flexShrink: 1, minHeight: 0 }} showsVerticalScrollIndicator>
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
            <View style={[sx.box2, i.allowed && { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' }]}>{i.allowed ? <GoldIcon name="check" size={20} /> : null}</View>
            <Text style={[{ flex: 1, fontSize: 14, fontWeight: '700', color: '#382D20' }, al]}>{i.label}</Text>
            <Text style={{ fontSize: 11, color: '#6B5D49' }}>{i.key}</Text>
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

  type Nav = 'profile' | 'submissions' | 'dashboard' | 'books' | 'requests' | 'loans' | 'notices' | 'projects' | 'members' | 'staff' | 'permissions' | 'activities' | 'stats' | 'audit' | 'categories' | 'guestProfile';
  const [activeNav, setActiveNav] = useState<Nav>('dashboard');
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>('all');
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<number | 'all'>('all');

  const [books, setBooks] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [activities, setActivities] = useState<any[]>([]);
  const [activityRequests, setActivityRequests] = useState<any[]>([]);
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
  const [libraryProfile, setLibraryProfile] = useState<any>({ library_title: 'منظومة لإدارة مكتبة كلية العلوم - جامعة الزنتان', hero_subtitle: 'منظومة المكتبة - جامعة الزنتان', university_about: '', library_about: '', mission: '', vision: '', website_url: 'https://uoz.edu.ly' });
  const [menuVisible, setMenuVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const saveMyProfile = async () => {
    if (!editName.trim() || !editEmail.trim()) { notify('تنبيه', 'أدخل الاسم والبريد الإلكتروني'); return; }
    setProfileBusy(true);
    try {
      const { ok, data } = await apiRequest('/me/profile', 'PUT', { name: editName.trim(), email: editEmail.trim() });
      if (ok) {
        const next = { ...currentUser, name: editName.trim(), email: editEmail.trim().toLowerCase() };
        setCurrentUser(next);
        try { await AsyncStorage.setItem('userData', JSON.stringify(next)); } catch (e) {}
        notify('تم ✅', 'تم تحديث بياناتك');
        setProfileVisible(false);
      } else notify('خطأ ❌', data?.error || 'تعذر تحديث البيانات');
    } catch (e) { notify('خطأ', 'تعذر الاتصال بالخادم'); }
    finally { setProfileBusy(false); }
  };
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
  const [bookDept, setBookDept] = useState('');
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
  const [editingActivityId, setEditingActivityId] = useState<number | null>(null);
  const [actTitle, setActTitle] = useState('');
  const [actDesc, setActDesc] = useState('');
  const todayStr = () => new Date().toISOString().slice(0, 10);
  const [actDate, setActDate] = useState(todayStr());
  const [actImage, setActImage] = useState<any>(null);
  const [actDept, setActDept] = useState('');
  const [confPass, setConfPass] = useState('');
  const [pwStep, setPwStep] = useState<1 | 2>(1);
  const [pwBusy, setPwBusy] = useState(false);

  const fetchAllData = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem('userData');
      if (stored) {
        const u = JSON.parse(stored); setCurrentUser(u); AUTH_TOKEN = u?.token || '';
        const r = String(u?.role || '').toLowerCase();
        if (r === 'librarian') { router.replace('/Staff'); return; }   // الموظف له واجهته الخاصة
        if (r !== 'admin') { router.replace('/home'); return; }
      }

      const [rb, ra] = await Promise.all([
        fetch(`${API_BASE_URL}/admin/books`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/activities`),
      ]);
      if (rb.ok) setBooks(await rb.json());
      if (ra.ok) setActivities(await ra.json());
      try { const rr = await fetch(`${API_BASE_URL}/admin/activity-participation`, { headers: authHeaders() }); if (rr.ok) setActivityRequests(await rr.json()); } catch (e) {}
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


  const pendingBooks = books.filter(b => !b.IsApproved);
  const pendingProjects = projects.filter(p => !p.IsApproved);
  const pendingActivityRequests = activityRequests.filter(r => r.Status === 'Pending');
  const pendingCount = pendingBooks.length + pendingProjects.length + pendingActivityRequests.length;
  const isAdmin = currentUser?.role === 'Admin';
  const studentsCount = members.filter(m => m.role === 'Student').length;
  const isNewMember = (m: any) => !!m.created_at && Date.now() - new Date(m.created_at).getTime() < 7 * 86400000;
  const newMembersCount = members.filter(isNewMember).length;

  // تجميع الكتب حسب «قسم الكتاب» الفعلي (أقسام الكتب)، وعند غياب القسم يُستخدم حقل Department
  const booksByDept = useMemo(() => {
    const m: Record<string, { n: number; id: number | null; list: any[] }> = {};
    books.forEach(b => {
      const name = b.CategoryName || b.Department || t('غير محدد', 'Unspecified');
      if (!m[name]) m[name] = { n: 0, id: b.category_id != null && b.CategoryName ? Number(b.category_id) : null, list: [] };
      m[name].n += 1; m[name].list.push(b);
    });
    return Object.entries(m).sort((a, b) => b[1].n - a[1].n);
  }, [books, lang]);

  const q = search.trim().toLowerCase();
  const match = (...vals: any[]) => !q || vals.some(v => String(v || '').toLowerCase().includes(q));
  const filteredBooks = books.filter(b => (deptFilter === 'all' || b.Department === deptFilter) && (categoryFilter === 'all' || Number(b.category_id) === categoryFilter) && match(b.Title, b.Author, b.ISBN, b.Department, b.CategoryName));
  const filteredProjects = projects.filter(p => (deptFilter === 'all' || p.Department === deptFilter) && match(p.Title, p.Students, p.Supervisor, p.Department, p.Year));
  const filteredActivities = activities.filter(a => match(a.Title, a.Description));






  const openActivityForm = (a?: any) => { setEditingActivityId(a?.id || null); setActTitle(a?.Title || ''); setActDesc(a?.Description || ''); setActDate(a?.ActivityDate ? String(a.ActivityDate).slice(0,10) : todayStr()); setActDept(a?.Department || ''); setActImage(null); setActivityModal(true); };

  const handleAddActivity = async () => {
    if (!actTitle.trim()) { notify(t('تنبيه', 'Notice'), t('أدخل عنوان النشاط', 'Enter title')); return; }
    if (actDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(actDate.trim())) { notify(t('تنبيه', 'Notice'), t('اكتب التاريخ بصيغة 2026-11-30', 'Use format YYYY-MM-DD')); return; }
    setSaving(true);
    try {
      const imageUrl = actImage ? await uploadPickedFile(actImage) : '';
      const payload = { title: actTitle, description: actDesc, date: actDate.trim(), image_url: imageUrl, department: actDept };
      const { ok, data } = await apiRequest(editingActivityId ? `/activities/${editingActivityId}` : '/activities', editingActivityId ? 'PUT' : 'POST', payload);
      if (ok) {
        notify(t('نجاح ✅', 'Success ✅'), editingActivityId ? 'تم تعديل النشاط' : t('تمت إضافة النشاط وسيظهر في صفحة التعريف بالمكتبة', 'Added'));
        setActTitle(''); setActDesc(''); setActDate(todayStr()); setActImage(null); setActDept(''); setActivityModal(false); setEditingActivityId(null); fetchAllData();
      } else notify(t('خطأ ❌', 'Error ❌'), data.error || t('فشل الإضافة', 'Failed'));
    } catch (e: any) { notify(t('خطأ', 'Error'), e?.message || t('تعذر الاتصال', 'Connection failed')); }
    finally { setSaving(false); }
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
      <View style={[{ marginTop: 14, paddingVertical: 10, backgroundColor: C.card }, Platform.OS === 'web' ? ({ position: 'sticky', bottom: 0, zIndex: 5 } as any) : null]}><Btn label={saving ? 'جاري الحفظ...' : '💾 حفظ واجهة الضيف'} onPress={saving ? undefined : saveLibraryProfile} /></View>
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

  const navScrollRef = useRef<any>(null);
  const navScrollY = useRef(0);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: any) => {
      const tag = String(e.target?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || e.target?.isContentEditable) return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const next = Math.max(0, navScrollY.current + (e.key === 'ArrowDown' ? 70 : -70));
      navScrollRef.current?.scrollTo?.({ y: next, animated: true });
      navScrollY.current = next;
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const goNav = (n: Nav) => { setActiveNav(n); setDeptFilter('all'); setCategoryFilter('all'); setSearch(''); setMenuVisible(false); };

  // رمز كل عنصر هو اسم الأيقونة الذهبية من ملف الصور المرفق (لا إيموجي)
  const NAV: { key: Nav; icon: string; ar: string; en: string; count?: number }[] = [
    { key: 'dashboard', icon: '📊', ar: 'لوحة التحكم', en: 'Dashboard' },
    { key: 'books', icon: '📚', ar: 'إدارة الكتب والنسخ', en: 'Books', count: books.length },
    { key: 'submissions', icon: '📥', ar: 'طلبات إضافة الكتب والمشاريع', en: 'Submissions' },
    { key: 'requests', icon: '⏳', ar: 'طلبات الحجز والاستعارة', en: 'Requests' },
    { key: 'loans', icon: '🔁', ar: 'المتأخرات والغرامات', en: 'Loans and fines' },
    { key: 'projects', icon: '🎓', ar: 'مشاريع التخرج', en: 'Projects' },
    { key: 'members', icon: '🪪', ar: 'الأعضاء والبطاقات', en: 'Members', count: members.length },
    { key: 'staff', icon: '👥', ar: 'الموظفون', en: 'Staff', count: members.filter(m => m.role !== 'Student').length },
    { key: 'permissions', icon: '🔑', ar: 'صلاحيات الموظفين', en: 'Permissions' },
    { key: 'categories', icon: '🗂️', ar: 'أقسام الكتب', en: 'Categories', count: categories.length },
    { key: 'guestProfile', icon: '🌐', ar: 'واجهة الضيف والتعريف', en: 'Guest page' },
    { key: 'activities', icon: '📅', ar: 'الأنشطة', en: 'Activities', count: activities.length },
    { key: 'stats', icon: '📈', ar: 'الإحصائيات والتقارير', en: 'Stats & Reports' },
    { key: 'audit', icon: '📜', ar: 'سجل التدقيق', en: 'Audit Log' },
    { key: 'notices', icon: '🔔', ar: 'الإشعارات', en: 'Notifications' },
    { key: 'profile', icon: '👤', ar: 'الملف الشخصي', en: 'Profile' },
  ];

  const StatCard = ({ icon, value, label, color, onPress }: any) => (
    <Still style={{ flexGrow: 1, flexBasis: isWide ? 190 : '47%' }}>
      <PressFx sparkle onPress={onPress} style={styles.statCard} rippleColor={color + '33'}>
        <View style={[styles.statIcon, { backgroundColor: '#F4EAD3', borderWidth: 1, borderColor: '#D4B46A' }]}><GoldIcon name={icon} size={34} /></View>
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

  const ItemCard = ({ icon, title, lines, badges, actions, image, requester, initial }: any) => (
    <Still>
    <View style={[styles.itemCard, row]}>
      {image ? <Image source={{ uri: image }} style={styles.itemThumb} resizeMode="cover" /> : initial ? <View style={[styles.itemIcon, { backgroundColor: C.gold }]}><Text style={{ color: '#fff', fontSize: 24, fontWeight: '900' }}>{initial}</Text></View> : <View style={styles.itemIcon}>{GOLD_ICONS[icon] ? <GoldIcon name={icon} size={30} /> : <Text style={{ fontSize: 24 }}>{icon}</Text>}</View>}
      <View style={{ flex: 1, marginHorizontal: 10 }}>
        <Text style={[styles.itemTitle, al]} numberOfLines={2}>{title}</Text>
        {lines.filter(Boolean).map((l: string, i: number) => <Text key={i} style={[styles.itemLine, al]} numberOfLines={2}>{l}</Text>)}
        {requester ? (
          <View style={[{ alignItems: 'center', gap: 8, marginTop: 8, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12, backgroundColor: '#FBF6EA', borderWidth: 1, borderColor: '#E7D3A1' }, row]}>
            {requester.avatar ? <Image source={{ uri: resolvePdfUrl(requester.avatar) }} style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: C.gold }} />
              : <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700' }}>{String(requester.name || '؟').trim().charAt(0)}</Text></View>}
            <View style={{ flex: 1 }}>
              <Text style={[{ fontSize: 11, color: C.muted }, al]}>{t('مقدّم الطلب', 'Requested by')}</Text>
              <Text style={[{ fontSize: 13, fontWeight: '700', color: C.dark }, al]} numberOfLines={1}>{requester.name || t('طالب', 'Student')}</Text>
            </View>
          </View>
        ) : null}
        <View style={[{ flexWrap: 'wrap', gap: 6, marginTop: 6 }, row]}>{badges}</View>
        <View style={[{ flexWrap: 'wrap', gap: 6, marginTop: 10 }, row]}>{actions}</View>
      </View>
    </View>
    </Still>
  );

  const CategoryChips = () => (
    <HScroll rtl style={{ marginBottom: 12 }}
      contentContainerStyle={[{ gap: 6 }, row]}>
      {[{ id: 'all', Name: t('كل الأقسام', 'All sections') }, ...categories].map(c => (
        <TouchableOpacity key={String(c.id)} onPress={() => { setCategoryFilter(c.id === 'all' ? 'all' : Number(c.id)); setDeptFilter('all'); }}
          style={[styles.chip, categoryFilter === (c.id === 'all' ? 'all' : Number(c.id)) && { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' }, { flexDirection: 'row', alignItems: 'center', gap: 5 }]}>
          {c.image_url ? <Image source={{ uri: resolvePdfUrl(c.image_url) }} style={{ width: 20, height: 20, borderRadius: 10 }} /> : null}
          <Text style={[styles.chipTxt, categoryFilter === (c.id === 'all' ? 'all' : Number(c.id)) && { color: '#6B4E1E' }]}>{c.Name}</Text>
        </TouchableOpacity>
      ))}
    </HScroll>
  );
  const DeptChips = () => (
    <HScroll rtl style={{ marginBottom: 12 }} contentContainerStyle={[{ gap: 6 }, row]}>
      {['all', ...DEPARTMENTS].map(d => <TouchableOpacity key={d} onPress={() => setDeptFilter(d)} style={[styles.chip, deptFilter === d && { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' }]}><Text style={[styles.chipTxt, deptFilter === d && { color: '#6B4E1E' }]}>{d === 'all' ? t('الكل', 'All') : d}</Text></TouchableOpacity>)}
    </HScroll>
  );


  const formatDate = (d: any) => { try { return new Date(d).toLocaleDateString(rtl ? 'ar' : 'en-GB'); } catch (e) { return ''; } };






  const renderActivities = () => (
    <>
      <SectionHeader title={`${t('أنشطة المكتبة', 'Library activities')} (${filteredActivities.length})`} actionLabel={t('+ إضافة نشاط', '+ Add activity')} onAction={() => openActivityForm()} />
      {filteredActivities.length === 0 ? <Empty text={t('لا توجد أنشطة', 'No activities')} /> : filteredActivities.map(a => (
        <ItemCard key={a.id} icon="🏛️" image={a.image_url ? resolvePdfUrl(a.image_url) : undefined} title={pick(a, 'Title')} lines={[pick(a, 'Description'), `📅 ${formatDate(a.ActivityDate)}`, pick(a, 'Department') ? `🏛️ ${pick(a, 'Department')}` : '']}
          badges={[]} actions={[<Btn key="e" small outline label="✏️ تعديل" onPress={() => openActivityForm(a)} />,<Btn key="x" small outline label={t('🗑️ حذف', '🗑️ Delete')} color={C.red} onPress={() => handleDelete('activity', a.id, pick(a, 'Title'))} />]} />
      ))}
    </>
  );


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
        <HScroll rtl style={{ marginBottom: 12 }} contentContainerStyle={[{ gap: 6 }, row]}>
          {filters.map(f => (
            <PressFx key={f.k} onPress={() => setMemberFilter(f.k)} scaleTo={0.93}
              style={[styles.chip, memberFilter === f.k && { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' }]}>
              <Text style={[styles.chipTxt, memberFilter === f.k && { color: '#6B4E1E' }]}>{rtl ? f.ar : f.en}</Text>
            </PressFx>
          ))}
        </HScroll>
        {list.length === 0 ? <Empty text={t('لا يوجد أعضاء مطابقون', 'No matching members')} /> : list.map((m, i) => (
          <Still key={`m${m.id}`} delay={Math.min(i, 8) * 50}>
            <ItemCard icon="user" image={m.avatar_url ? resolvePdfUrl(m.avatar_url) : undefined} initial={String(m.name || '?').trim().charAt(0)} title={m.name}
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
              <Btn key="view" small label={t('📚 عرض الكتب', '📚 View books')} onPress={() => { setActiveNav('books'); setDeptFilter('all'); setCategoryFilter(Number(c.id)); setSearch(''); }} />,
              <Btn key="e" small outline label={t('✏️ تعديل', '✏️ Edit')} onPress={() => openCatForm(c)} />,
              <Btn key="x" small outline label={t('🗑️ حذف', '🗑️ Delete')} color={C.red} onPress={() => handleDeleteCategory(c)} />,
            ]} />
        ))}
      </>
    );
  };

  const content = { categories: renderCategories, members: renderMembers,
    dashboard: () => <AdminHome go={(k: any) => setActiveNav(k)} />,
    submissions: () => <SubmissionsPage staff />,
    profile: () => <ProfilePage />,
    books: () => <LibraryScreen section="الكتب الورقية" />,
    requests: () => <LibraryScreen section="طلبات الحجز" />,
    loans: () => <LibraryScreen section="الإعارات" initialFilter="late" />,
    notices: () => <LibraryScreen section="الإشعارات" />,
    projects: () => <ProjectsPage staff />,
    staff: () => <StaffPanel api={API_BASE_URL} token={AUTH_TOKEN || currentUser?.token || ''} rtl={rtl} meId={currentUser?.id} reloadKey={members.length} onCard={(m: any) => setMemberModal(m)} onCreate={() => setStaffModal(true)} onReset={(m: any) => setResetTarget(m)} onChanged={fetchAllData} />,
    permissions: () => <PermissionsPanel api={API_BASE_URL} token={AUTH_TOKEN || currentUser?.token || ''} rtl={rtl} />,
    activities: renderActivities,
    stats: () => <StatsPage />,
    audit: () => <AuditPanel api={API_BASE_URL} token={AUTH_TOKEN || currentUser?.token || ''} rtl={rtl} isAdmin={isAdmin} />, guestProfile: renderLibraryProfile }[activeNav]();


  const ACCOUNT = [
    { i: 'user', l: 'الملف الشخصي', a: () => setActiveNav('profile') },
                    { i: 'card', l: 'بطاقتي ورمز QR', a: () => setQrModal(true) },
                    { i: 'camera', l: 'مسح بطاقة عضو', a: () => openScanner('member') },
                    { i: 'gallery', l: 'تغيير الصورة الشخصية', a: () => pickBookImage('avatar') },
                    { i: '✏️', l: 'تعديل بياناتي (الاسم والبريد)', a: () => { setEditName(currentUser?.name || ''); setEditEmail(currentUser?.email || ''); setProfileVisible(true); } },
                    { i: 'check', l: 'تغيير كلمة المرور', a: () => setPasswordModal(true) },
                    { i: 'chart', l: 'تحديث البيانات', a: () => fetchAllData() },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      
      <Shell logo={require('../../assets/images/مكتبة .png')} roleLabel="لوحة تحكم مدير المكتبة" user={currentUser}
        menu={NAV.map(n => ({ key: n.key, label: rtl ? n.ar : n.en, badge: n.count }))} active={activeNav} onSelect={(k) => setActiveNav(k as Nav)}
        search={search} onSearch={(v) => { setSearch(v); if (v && activeNav === 'dashboard') setActiveNav('books'); }}
        account={ACCOUNT.map(x => ({ label: x.l, onPress: x.a }))} onLogout={handleLogout} onBell={() => setActiveNav('notices')}
        onLang={() => setLang(rtl ? 'en' : 'ar')} langLabel={rtl ? 'English' : 'عربي'} loading={loading}>
        {content}
      </Shell>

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

      {/* نموذج المشروع */}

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
          <ScrollView style={{ flexShrink: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
            <Text style={[styles.modalTitle, al]}>{editingActivityId ? '✏️ تعديل النشاط' : t('🏛️ إضافة نشاط جديد', '🏛️ Add activity')}</Text>
            <Field rtl={rtl} label={t('عنوان النشاط *', 'Title *')} value={actTitle} onChangeText={setActTitle} />
            <Field rtl={rtl} label={t('وصف النشاط', 'Description')} value={actDesc} onChangeText={setActDesc} multiline />
            <Text style={[styles.label, al]}>{t('تاريخ النشاط (سنة-شهر-يوم)', 'Date (YYYY-MM-DD)')}</Text>
            <View style={[{ gap: 8, marginBottom: 10 }, row]}>
              <TextInput style={[styles.input, al, { flex: 1 }]} value={actDate} onChangeText={setActDate} placeholder="2026-11-30" placeholderTextColor="#A8997F" autoCapitalize="none" />
              <Btn outline label={t('اليوم', 'Today')} onPress={() => setActDate(todayStr())} />
            </View>
            <Text style={[styles.label, al]}>{t('القسم المرتبط بالنشاط', 'Related department')}</Text>
            <View style={[{ flexWrap: 'wrap', gap: 6, marginBottom: 10 }, row]}>
              {['', ...DEPARTMENTS].map(d => (
                <TouchableOpacity key={d || 'general'} style={[styles.chip, actDept === d && { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' }]} onPress={() => setActDept(d)}>
                  <Text style={[styles.chipTxt, actDept === d && { color: '#6B4E1E' }]}>{d || t('نشاط عام', 'General')}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity style={[styles.filePicker, { borderColor: C.gold }]} onPress={() => pickBookImage('activity')}>
              <Text style={[styles.filePickerTxt, { color: C.primary }]}>{actImage ? t('🖼️ تم اختيار صورة النشاط', '🖼️ Image selected') : t('🖼️ إرفاق صورة للنشاط', '🖼️ Attach activity image')}</Text>
            </TouchableOpacity>
          </ScrollView>
          <View style={[{ gap: 8, marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#EADBBE' }, row]}>
            <View style={{ flex: 1 }}><Btn label={saving ? '...' : t('نشر', 'Publish')} onPress={saving ? undefined : handleAddActivity} /></View>
            <View style={{ flex: 1 }}><Btn outline label={t('إلغاء', 'Cancel')} color={C.muted} onPress={() => setActivityModal(false)} /></View>
          </View>
        </PopIn></View>
      </Modal>

      {/* الملف الشخصي / الحساب والخصوصية */}
      <Modal visible={profileVisible} transparent animationType="fade" onRequestClose={() => setProfileVisible(false)}>
        <View style={styles.overlay}><PopIn style={[styles.modalBox, { maxWidth: 400 }]}>
          <CloseX onPress={() => setProfileVisible(false)} />
          <Text style={[styles.modalTitle, al]}>✏️ تعديل بياناتي</Text>
          <Text style={[styles.itemLine, al, { fontSize: 15, fontWeight: 'bold', marginBottom: 4 }]}>الاسم</Text>
          <TextInput style={[styles.input, al]} value={editName} onChangeText={setEditName} placeholder="الاسم الكامل" placeholderTextColor="#A8997F" />
          <Text style={[styles.itemLine, al, { fontSize: 15, fontWeight: 'bold', marginBottom: 4, marginTop: 10 }]}>البريد الإلكتروني</Text>
          <TextInput style={[styles.input, al]} value={editEmail} onChangeText={setEditEmail} placeholder="name@example.com" placeholderTextColor="#A8997F" autoCapitalize="none" keyboardType="email-address" />
          <Text style={[styles.itemLine, al, { fontSize: 14, marginTop: 10 }]}>الصلاحية: {({ Admin: 'مدير النظام', Librarian: 'أمين مكتبة' } as any)[currentUser?.role] || currentUser?.role || 'موظف'}</Text>
          <View style={{ marginTop: 15, width: '100%', gap: 8 }}>
            <Btn label={profileBusy ? 'جارٍ الحفظ...' : 'حفظ التعديلات'} onPress={saveMyProfile} />
            <Btn outline label="إغلاق" onPress={() => setProfileVisible(false)} />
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
          <ScrollView style={{ flexShrink: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
            <MemberCard member={{ id: currentUser?.id, name: currentUser?.name, email: currentUser?.email, role: currentUser?.role || 'Librarian', qr: myQr, avatar_url: currentUser?.avatar_url }} />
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
            <ScrollView style={{ flexShrink: 1, minHeight: 0 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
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
              <PressFx key={r} onPress={() => setSRole(r)} scaleTo={0.94} style={[styles.chip, { flex: 1, alignItems: 'center' }, sRole === r && { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' }]}>
                <Text style={[styles.chipTxt, sRole === r && { color: '#6B4E1E' }]}>{r === 'Librarian' ? t('📚 أمين مكتبة', '📚 Librarian') : t('👑 مدير', '👑 Admin')}</Text>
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
  container: { flex: 1, backgroundColor: C.bg, ...(Platform.OS === 'web' ? ({ height: '100%', overflow: 'hidden' } as any) : {}) },
  ruleSwitch: { width: 104, height: 48, borderRadius: 26, padding: 5, alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#F6EFE2', borderWidth: 1, borderColor: C.border, flexShrink: 0 },
  ruleSwitchOn: { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' },
  ruleSwitchKnob: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#FCF9F3', borderWidth: 1, borderColor: '#E8E0D2', shadowColor: '#382D20', shadowOpacity: 0.14, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  ruleSwitchText: { color: C.muted, fontSize: 13, fontWeight: '900', letterSpacing: 1 },
  sidebar: { width: 260, ...(Platform.OS === 'web' ? ({ height: '100%', maxHeight: '100%' } as any) : {}), backgroundColor: C.card, borderColor: C.border, borderLeftWidth: 1, borderRightWidth: 1 },
  brand: { alignItems: 'center', paddingVertical: 22, backgroundColor: '#F6EFE2', overflow: 'hidden', borderBottomWidth: 1, borderBottomColor: '#D4B46A' },
  brandOrbA: { position: 'absolute', width: 170, height: 170, borderRadius: 85, backgroundColor: 'rgba(214,183,109,0.22)', top: -70, right: -40 },
  brandOrbB: { position: 'absolute', width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(255,255,255,0.7)', bottom: -40, left: -25 },
  brandLogo: { width: 58, height: 58, borderRadius: 29, backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#D6B76D', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  brandTitle: { fontSize: 19, fontWeight: '900', color: '#382D20' },
  brandSub: { fontSize: 14, color: '#6B5D49', marginTop: 2 },
  navItem: { alignItems: 'center', gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14, marginBottom: 4, borderWidth: 1, borderColor: 'transparent' },
  navIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  navItemActive: { backgroundColor: '#F1E5CC', borderColor: '#D6B76D' },
  navTxt: { fontSize: 17, fontWeight: 'bold', color: C.dark },
  navCount: { backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 },
  navCountTxt: { fontSize: 15, fontWeight: 'bold', color: C.primary },

  topbar: { alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border, zIndex: 50 },
  searchBox: { flex: 1, alignItems: 'center', gap: 8, backgroundColor: C.soft, borderRadius: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: C.border },
  searchInput: { flex: 1, paddingVertical: 9, fontSize: 17, color: C.dark },
  topBtn: { backgroundColor: C.soft, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: C.border },
  topBtnTxt: { fontSize: 16, fontWeight: 'bold', color: C.dark },
  userBtn: { alignItems: 'center', gap: 8 },
  avatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#EBDDC0', alignItems: 'center', justifyContent: 'center' },
  
  dropdown: { position: 'absolute', top: 52, width: 250, backgroundColor: C.card, borderRadius: 14, borderWidth: 1, borderColor: C.border, zIndex: 999, elevation: 20, shadowColor: '#8A7658', shadowOpacity: 0.18, shadowRadius: 12, overflow: 'hidden' },
  dropHeader: { padding: 14, backgroundColor: '#F6EFE2', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#D4B46A' },
  dropAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#EBDDC0', borderWidth: 1.5, borderColor: '#D6B76D', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  dropRole: { marginTop: 8, backgroundColor: 'rgba(214,183,109,0.35)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  dropRoleTxt: { color: '#6B4E1E', fontSize: 14, fontWeight: 'bold' },
  dropIcon: { width: 28, height: 28, borderRadius: 9, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  dropHeaderTitle: { fontSize: 18, fontWeight: '900', color: '#382D20' },
  dropHeaderSub: { fontSize: 14, color: '#6B5D49', marginTop: 2 },
  dropItem: { paddingVertical: 11, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: C.soft },
  dropTxt: { fontSize: 16, fontWeight: 'bold', color: C.dark },
  
  mobileNav: { flexGrow: 0, paddingVertical: 10, backgroundColor: C.card, borderBottomWidth: 1, borderBottomColor: C.border },

  body: { padding: 16, paddingBottom: 60 },
  statsGrid: { flexWrap: 'wrap', gap: 12, marginBottom: 14 },
  statCard: { backgroundColor: C.card, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: C.border, alignItems: 'center', shadowColor: '#8A7658', shadowOpacity: 0.06, shadowRadius: 8, elevation: 2 },
  statIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  statNum: { fontSize: 28, fontWeight: '900', color: C.dark },
  statLabel: { fontSize: 16, fontWeight: 'bold', color: C.muted, marginTop: 2, textAlign: 'center' },

  panel: { backgroundColor: C.card, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: C.border, shadowColor: '#8A7658', shadowOpacity: 0.07, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  panelTitle: { fontSize: 19, fontWeight: 'bold', color: C.dark, marginBottom: 12, flex: 1 },
  barLabel: { fontSize: 16, fontWeight: 'bold', color: C.dark, marginBottom: 4 },
  barCount: { fontSize: 15, fontWeight: 'bold', color: '#8A6A33', marginBottom: 4, backgroundColor: '#F1E5CC', borderRadius: 8, paddingHorizontal: 8, overflow: 'hidden' },
  deptBooks: { marginTop: 8, padding: 10, borderRadius: 12, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D4B46A' },
  deptBookRow: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  barBg: { height: 8, borderRadius: 4, backgroundColor: '#F1E8D6', overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#C9A24A' },
  miniRow: { alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.soft },
  readLink: { color: C.blue, fontWeight: 'bold', fontSize: 16 },

  sectionHeader: { justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 10 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: C.dark, flex: 1 },
  itemCard: { backgroundColor: C.card, borderRadius: 18, padding: 15, marginBottom: 11, borderWidth: 1, borderColor: C.border, alignItems: 'flex-start', shadowColor: '#8A7658', shadowOpacity: 0.05, shadowRadius: 9, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  itemThumb: { width: 60, height: 76, borderRadius: 12, borderWidth: 1, borderColor: C.border, backgroundColor: C.soft },
  itemIcon: { width: 46, height: 46, borderRadius: 14, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  itemTitle: { fontSize: 18, fontWeight: 'bold', color: C.dark },
  itemLine: { fontSize: 16, color: C.muted, marginTop: 3 },
  empty: { alignItems: 'center', paddingVertical: 30, gap: 8 },
  emptyTxt: { color: C.muted, fontSize: 17, fontWeight: 'bold' },

  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  badgeTxt: { fontSize: 14, fontWeight: 'bold' },
  btn: { paddingVertical: 9, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  btnSmall: { paddingVertical: 5, paddingHorizontal: 11, borderRadius: 10 },
  btnTxt: { color: '#6B4E1E', fontWeight: 'bold', fontSize: 16 },
  chip: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 20, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  chipTxt: { fontSize: 15, fontWeight: 'bold', color: C.dark },

  overlay: { flex: 1, backgroundColor: 'rgba(73,61,46,0.35)', justifyContent: 'center', alignItems: 'center', padding: 14 },
  modalBox: { width: '100%', maxWidth: 520, maxHeight: '92%',backgroundColor: C.card, borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#D4B46A', overflow: 'hidden' },
  modalTitle: { fontSize: 19, fontWeight: '900', color: C.dark, marginBottom: 14, paddingHorizontal: 40 },
  label: { fontSize: 16, fontWeight: 'bold', color: C.dark, marginBottom: 5 },
  input: { backgroundColor: C.soft, borderRadius: 10, padding: 10, fontSize: 17, color: C.dark, borderWidth: 1, borderColor: C.border },
  filePicker: { backgroundColor: C.soft, borderRadius: 12, padding: 14, alignItems: 'center', borderWidth: 1.5, borderColor: C.border, borderStyle: 'dashed' },
  filePickerTxt: { fontSize: 16, fontWeight: 'bold', color: C.dark },
  hint: { fontSize: 15, color: C.muted, marginTop: 6 },
  
  accountBox: { backgroundColor: C.soft, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.border, width: '100%' },
  qrContainerBox: { alignItems: 'center', backgroundColor: C.soft, padding: 16, borderRadius: 14, borderWidth: 1, borderColor: C.border, width: '100%', marginVertical: 6 },
  qrAvatarBox: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#FFF', borderWidth: 1, borderColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  qrMockCode: { padding: 10, backgroundColor: '#FFF', borderRadius: 8, marginTop: 10, alignItems: 'center', borderWidth: 1, borderColor: C.border },
  qrBadgeRole: { backgroundColor: C.primary + '22', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginTop: 10 },

  viewerBar: { alignItems: 'center', gap: 10, padding: 10, backgroundColor: '#111' },
  viewerTitle: { flex: 1, color: '#fff', fontWeight: 'bold', fontSize: 18 },
  scanFrameWrap: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  scanFrame: { width: 250, height: 250 },
  corner: { position: 'absolute', width: 40, height: 40, borderColor: '#C9A961', borderRadius: 6 },
  scanBanner: { borderWidth: 1, borderRadius: 12, padding: 10, marginBottom: 12 },
  scannerText: { color: '#fff', backgroundColor: 'rgba(0,0,0,0.6)', padding: 10, borderRadius: 8, textAlign: 'center', fontSize: 17, fontWeight: 'bold' },
});