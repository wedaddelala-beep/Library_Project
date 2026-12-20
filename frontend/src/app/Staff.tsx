import { SERVER_URL as SHARED_SERVER_URL, API_BASE_URL as SHARED_API_BASE_URL } from '../lib/server';
import { QRCode } from '../components/qr-code';
import { Shell } from '../components/shell';
import LibraryScreen from './library';
import { NavIcon, StaffHome, StatsPage } from '../components/dashboards';
import { ProfilePage, ProjectsPage, SubmissionsPage } from '../components/pages';
import React, { useState, useCallback, useEffect, useMemo } from 'react';
import {
  StyleSheet, View, TextInput, ScrollView, TouchableOpacity, SafeAreaView, Modal, Alert as RNAlert,
  Linking, Image, Platform, useWindowDimensions, ActivityIndicator, Pressable,
} from 'react-native';
import { Stack, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { HScroll, VScroll } from '../lib/Scroll-kit';
import { Text as RNText } from '../lib/gold-ui';
import { GoldIcon as BaseGoldIcon, GOLD_ICONS } from '../components/icons';
import { Text as NativeText } from 'react-native';
import { StatsPanel, MemberCard } from '../lib/shared-panels';
const SEM_ICONS: Record<string, string> = {
  graduationCap: '🎓', folder: '📚', chart: '📊', user: '👤', calendar: '📅', search: '🔍', clock: '⏳', globe: '🌐',
  card: '🪪', gallery: '🗂️', checklist: '🛠️', notes: '📥', location: '📍', email: '✉️', check: '✔️', chat: '💬', camera: '📷',
};
function GoldIcon(props: any) {
  const { name, size = 24 } = props;
  const glyph = SEM_ICONS[name] || name;
  return <NativeText style={{ fontSize: Math.round(size * 0.85), textAlign: 'center' }}>{glyph}</NativeText>;
}
import { getLanguage, setAppLanguage, useAppLanguage } from '../lib/lang';


// ترجمة واجهات النظام محلياً دون الحاجة إلى اتصال بخدمة ترجمة خارجية.
const UI_TRANSLATIONS: Record<string, string> = {
  'الملف الشخصي':'Profile','تغيير الصورة الشخصية 📷':'Change profile photo 📷','طالب جامعة الزنتان':'University of Zintan Student',
  'رقم القيد:':'Student ID:','بحث بمسح الباركود':'Scan barcode','عرض كود الـ QR الخاص بي 📱':'Show my QR code 📱',
  'حساب طالب موثق ✔':'Verified student account ✔','تغيير كلمة المرور والخصوصية':'Change password & privacy',
  'تصفح جميع الكتب':'Browse all books','مشاريع التخرج':'Graduation projects','عرض كل الكتب':'Show all books','مفضلتي':'My favorites',
  'تنزيلاتي':'My downloads','أنشطة الكلية والمكتبة':'Faculty & library activities',
  'ابحث عن كتاب، مؤلف، مشروع، أو نشاط...':'Search for a book, author, project, or activity...',
  'ابحث عن كتاب، مشروع، نشاط...':'Search for a book, project, or activity...',
  'مكتبة جامعة الزنتان':'Electronic Library - University of Zintan',
  'منظومة المكتبة':'Electronic Library','الأقسام':'Departments','الأقسام العلمية':'Academic Departments',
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
  '⭐ الكتب الأعلى تقييماً':'⭐ Top rated books','تقييم':'ratings','لا توجد تقييمات حتى الآن':'No ratings yet',
  'الثقافة':'Culture','اللغة الانجليزية English':'English Language','تقنية المعلومات':'Information Technology','الأدب':'Literature',
  'الفقه الإسلامي':'Islamic Jurisprudence','التاريخ':'History','الهندسة':'Engineering',
  'التنمية البشرية وتطوير الذات':'Human Development & Self Improvement','الروايات والقصص الأدبية':'Novels & Literary Stories',
  'أبحاث علمية':'Scientific Research','علم الفلسفة والمنطق':'Philosophy & Logic','علوم الفلك والجيولوجيا':'Astronomy & Geology',
  'قسم علم التقنية الحيوية':'Biotechnology Department','كتب إسلامية':'Islamic Books','علوم سياسية وإستراتيجية':'Political & Strategic Sciences',
  'أحياء دقيقة':'Microbiology','فيزياء':'Physics','دراسات عليا':'Postgraduate Studies','كتب علمية':'Scientific Books',
  'علوم الفلك':'Astronomy','ثقافة عامة':'General Culture','مجلات علمية':'Scientific Journals','أوراق بحثية':'Research Papers',
};
function translateNode(node: any): any {
  if (typeof node === 'string') return getLanguage() === 'en' ? (UI_TRANSLATIONS[node] || node) : node;
  if (Array.isArray(node)) return node.map(translateNode);
  if (React.isValidElement(node) && (node as any).props?.children !== undefined) {
    return React.cloneElement(node as any, undefined, translateNode((node as any).props.children));
  }
  return node;
}
function Text(props: any) {
  useAppLanguage();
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
const API_BASE_URL = SHARED_API_BASE_URL;
const SERVER_URL = SHARED_SERVER_URL;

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

// ============================================================================
// واجهة الموظفين (أمين المكتبة) - ألوان البيج والذهبي والأبيض
// كل شيء في قائمة واحدة تُفتح بالضغط على زر الملف الشخصي.
// الصلاحيات تأتي من الخادم (/me/permissions) ويتحكم بها المدير من لوحته.
// ============================================================================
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


const S = {
  bg: '#FFFFFF', card: '#FCF9F3', beige: '#F6EFE2', beige2: '#EBE1CF', border: '#D4B46A',
  gold: '#9C7638', goldDark: '#6F552F', goldLight: '#C4A258', text: '#382D20', muted: '#6B5D49',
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
  const bg = kind === 'gold' ? S.gold : kind === 'beige' ? S.beige2 : '#FCF9F3';
  const fg = kind === 'gold' ? '#FCF9F3' : S.goldDark;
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
      placeholder={placeholder} placeholderTextColor="#A8997F" multiline={multiline} secureTextEntry={secure}
      keyboardType={keyboardType} autoCapitalize={secure ? 'none' : undefined} />
  </View>
);

const Chips = ({ items, selected, onSelect }: { items: { k: any; label: string }[]; selected: any; onSelect: (k: any) => void }) => (
  <HScroll rtl style={{ marginBottom: 10 }} contentContainerStyle={{ gap: 6, flexDirection: 'row-reverse' }}>
    {items.map(it => (
      <TouchableOpacity key={String(it.k)} onPress={() => onSelect(it.k)} style={[st.chip, selected === it.k && st.chipOn]}>
        <Text style={[st.chipTxt, selected === it.k && { color: '#6B4E1E' }]}>{it.label}</Text>
      </TouchableOpacity>
    ))}
  </HScroll>
);

const ModalBox = ({ visible, onClose, title, children, footer }: any) => (
  <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
    <View style={st.overlay}>
      <View style={st.modalBox}>
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
          <Text style={st.modalTitle}>{title}</Text>
          <TouchableOpacity onPress={onClose} style={st.closeX}><Text style={{ color: S.goldDark, fontWeight: '900' }}>✕</Text></TouchableOpacity>
        </View>
        <ScrollView style={{ flexShrink: 1, minHeight: 0 }} showsVerticalScrollIndicator keyboardShouldPersistTaps="handled">{children}</ScrollView>
        {footer ? <View style={{ paddingTop: 10, marginTop: 8, borderTopWidth: 1, borderTopColor: '#EADBBE' }}>{footer}</View> : null}
      </View>
    </View>
  </Modal>
);

const StatTile = ({ icon, value, label, onPress }: any) => (
  <Pressable onPress={onPress} style={({ pressed }: any) => [st.stat, pressed && { opacity: 0.85 }]}>
    <GoldIcon name={icon} size={34} />
    <Text style={st.statNum}>{value}</Text>
    <Text style={st.statLabel}>{label}</Text>
  </Pressable>
);

type NavKey = 'profile' | 'submissions' | 'dashboard' | 'books' | 'requests' | 'loans' | 'notices' | 'projects' | 'activities' | 'categories' | 'pending' | 'stats';

export default function StaffScreen() {
  const language = useAppLanguage();
  const toggleLanguage = () => setAppLanguage(language === 'ar' ? 'en' : 'ar');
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
  const [bIsbn, setBIsbn] = useState(''); const [bIssueDate, setBIssueDate] = useState(''); const [bDept, setBDept] = useState('');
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
  const [editingActivityId, setEditingActivityId] = useState<number | null>(null);
  const [profileName, setProfileName] = useState(''); const [profileEmail, setProfileEmail] = useState('');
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
      setUser(u); setProfileName(u?.name || ''); setProfileEmail(u?.email || ''); TOKEN = u?.token || '';

      const rp = await fetch(`${API_BASE_URL}/me/permissions`, { headers: authHeaders() });
      if (rp.status === 401) { await AsyncStorage.removeItem('userData'); router.replace('/index'); return; }
      if (rp.ok) { const j = await rp.json(); setPerms(Array.isArray(j.permissions) ? j.permissions : []); }

      const [rb, ra, rc] = await Promise.all([
        fetch(`${API_BASE_URL}/admin/books`, { headers: authHeaders() }),
        fetch(`${API_BASE_URL}/activities`),
        fetch(`${API_BASE_URL}/categories`),
      ]);
      if (rb.ok) setBooks(await rb.json());
      if (ra.ok) setActivities(await ra.json());
      if (rc.ok) setCategories(await rc.json());
      try { const rr = await fetch(`${API_BASE_URL}/admin/activity-participation`, { headers: authHeaders() }); if (rr.ok) setRequests(await rr.json()); else setRequests([]); } catch (e) {}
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
  const ratedBooks = [...books].filter(b => Number(b.ratings_count || 0) > 0).sort((a,b) => Number(b.avg_rating || 0)-Number(a.avg_rating || 0) || Number(b.ratings_count || 0)-Number(a.ratings_count || 0)).slice(0,6);
  const pendingProjects = projects.filter(p => !p.IsApproved);
  const pendingReq = requests.filter(r => r.Status === 'Pending');
  const pendingCount = can('participation.review') ? pendingReq.length : 0;

  /* ---------- فتح الملفات ---------- */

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
  const deleteItem = async (type: 'book' | 'project', id: number, name: string) => {
    if (!(await confirmAction('تأكيد الحذف', `هل تريد حذف "${name}" نهائياً؟`))) return;
    const { ok, data } = await apiRequest(`/admin/delete/${type}/${id}`, 'DELETE');
    if (ok) { setDetailBook(null); notify('تم الحذف'); fetchAll(); } else notify('خطأ ❌', data.error || '');
  };
  const approve = async (type: 'book' | 'project', id: number) => {
    const { ok, data } = await apiRequest(`/admin/approve/${type}/${id}`, 'PUT');
    if (ok) { notify('تم ✅', 'تم القبول والنشر'); setDetailBook(null); fetchAll(); } else notify('خطأ', data.error || '');
  };

  /* ---------- المشاريع ---------- */

  /* ---------- الأنشطة ---------- */
  const openActForm = (activity?: any) => { setEditingActivityId(activity?.id || null); setATitle(activity?.Title || ''); setADesc(activity?.Description || ''); setADate(activity?.ActivityDate ? String(activity.ActivityDate).slice(0,10) : todayStr()); setADept(activity?.Department || ''); setAImage(null); setActModal(true); };
  const saveActivity = async () => {
    if (!aTitle.trim()) { notify('تنبيه', 'أدخل عنوان النشاط'); return; }
    if (aDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(aDate.trim())) { notify('تنبيه', 'اكتب التاريخ بصيغة 2026-11-30'); return; }
    setSaving(true);
    try {
      const imageUrl = aImage ? (await uploadPickedFile(aImage)).url : '';
      const payload = { title: aTitle, description: aDesc, date: aDate.trim(), image_url: imageUrl, department: aDept };
      const { ok, data } = await apiRequest(editingActivityId ? `/activities/${editingActivityId}` : '/activities', editingActivityId ? 'PUT' : 'POST', payload);
      if (ok) { notify('نجاح ✅', editingActivityId ? 'تم تعديل النشاط' : 'تمت إضافة النشاط'); setActModal(false); await fetchAll(); setNav('activities'); }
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
  const saveProfile = async () => {
    if (!profileName.trim() || !profileEmail.trim()) { notify('تنبيه','أدخل الاسم والبريد الإلكتروني'); return; }
    const {ok,data}=await apiRequest('/me/profile','PUT',{name:profileName.trim(),email:profileEmail.trim()});
    if(ok){const next={...user,name:profileName.trim(),email:profileEmail.trim()};setUser(next);await AsyncStorage.setItem('userData',JSON.stringify(next));notify('تم ✅','تم تحديث بياناتك');}else notify('خطأ ❌',data.error||'تعذر تحديث البيانات');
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
    { icon: 'folder', label: 'إدارة الكتب والنسخ', onPress: () => go('books'), active: nav === 'books' },
    { icon: 'notes', label: 'طلبات إضافة الكتب والمشاريع', onPress: () => go('submissions'), active: nav === 'submissions' },
    { icon: 'clock', label: 'طلبات الحجز والاستعارة', onPress: () => go('requests'), active: nav === 'requests' },
    { icon: 'alert', label: 'المتأخرات والغرامات', onPress: () => go('loans'), active: nav === 'loans' },
    { icon: 'graduationCap', label: 'مشاريع التخرج', onPress: () => go('projects'), active: nav === 'projects' },
    { icon: 'calendar', label: 'الأنشطة', onPress: () => go('activities'), badge: activities.length, active: nav === 'activities' },
    { icon: 'gallery', label: 'أقسام الكتب والمكتبة', onPress: () => go('categories'), badge: categories.length, active: nav === 'categories' },
    ...(can('participation.review') ? [{ icon: 'clock', label: 'الطلبات المعلقة', onPress: () => go('pending'), badge: pendingCount, active: nav === 'pending' }] : []),
    { icon: 'bell', label: 'الإشعارات', onPress: () => go('notices'), active: nav === 'notices' },
    { icon: 'user', label: 'الملف الشخصي', onPress: () => go('profile'), active: nav === 'profile' },
    ...(can('reports.books') ? [{ icon: 'chart', label: 'الإحصائيات', onPress: () => go('stats'), active: nav === 'stats' }] : []),
  ];
  const sidePages: MenuItem[] = [...pages, { icon: 'globe', label: 'التعرف على الكلية', onPress: () => router.push('/about') }];
  const quick: MenuItem[] = [
    ...(can('activities.manage') ? [{ icon: '➕', label: 'إضافة نشاط', onPress: () => { setMenuOpen(false); openActForm(); } }] : []),
  ];
  const account: MenuItem[] = [
    { icon: 'card', label: 'بطاقتي وبياناتي', onPress: () => { setMenuOpen(false); setProfileName(user?.name || ''); setProfileEmail(user?.email || ''); setQrModal(true); } },
    { icon: '🔑', label: 'تغيير كلمة المرور', onPress: () => { setMenuOpen(false); setPwModal(true); } },
  ];
  const MenuSection = ({ title, items }: { title: string; items: MenuItem[] }) => items.length === 0 ? null : (
    <View>
      <Text style={st.menuSection}>{title}</Text>
      {items.map((it, i) => (
        <TouchableOpacity key={i} style={[st.menuItem, it.active && st.menuItemOn]} onPress={it.onPress}>
          <GoldIcon name={it.icon} size={20} />
          <Text style={[st.menuTxt, it.active && { color: '#6B4E1E' }]}>{it.label}</Text>
          {it.badge !== undefined ? <View style={[st.menuBadge, it.active && { backgroundColor: '#FFFFFF' }]}><Text style={[st.menuBadgeTxt, it.active && { color: '#6B4E1E' }]}>{it.badge}</Text></View> : null}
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

  const Row = ({ icon, image, title, lines, actions, requester }: any) => (
    <View style={st.rowCard}>
      {image ? <Image source={{ uri: image }} style={st.rowThumb} resizeMode="cover" /> : <View style={[st.rowThumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: S.beige2 }]}><Text style={{ fontSize: 24 }}>{icon}</Text></View>}
      <View style={{ flex: 1, marginHorizontal: 10 }}>
        <Text style={st.rowTitle} numberOfLines={2}>{title}</Text>
        {lines.filter(Boolean).map((l: string, i: number) => <Text key={i} style={st.rowLine} numberOfLines={2}>{l}</Text>)}
        {requester ? (
          <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginTop: 8, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 12, backgroundColor: '#FBF6EA', borderWidth: 1, borderColor: '#E7D3A1' }}>
            {requester.avatar ? <Image source={{ uri: resolveUrl(requester.avatar) }} style={{ width: 38, height: 38, borderRadius: 19, borderWidth: 2, borderColor: S.gold }} />
              : <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: S.gold, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '700' }}>{String(requester.name || '؟').trim().charAt(0)}</Text></View>}
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, color: S.muted, textAlign: 'right' }}>مقدّم الطلب</Text>
              <Text style={{ fontSize: 13, fontWeight: '700', color: S.text, textAlign: 'right' }} numberOfLines={1}>{requester.name || 'طالب'}</Text>
            </View>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>{actions}</View>
      </View>
    </View>
  );

  /* ---------- الصفحات ---------- */





  const fmtDate = (d: any) => { try { return new Date(d).toLocaleDateString('ar'); } catch (e) { return ''; } };
  const renderActivities = () => {
    const list = activities.filter(a => match(a.Title, a.Description));
    return (
      <>
        <SectionHead title={`الأنشطة (${list.length})`} actionLabel={can('activities.manage') ? '+ إضافة نشاط' : undefined} onAction={openActForm} />
        {list.length === 0 ? <Empty text="لا توجد أنشطة" /> : list.map(a => (
          <Row key={a.id} icon="🏛️" image={a.image_url ? resolveUrl(a.image_url) : undefined} title={a.Title}
            lines={[fmtDate(a.ActivityDate), a.Department, a.Description]}
            actions={[can('activities.manage') ? <GBtn key="e" small kind="beige" label="✏️ تعديل" onPress={() => openActForm(a)} /> : null,can('activities.manage') ? <GBtn key="x" small kind="white" label="🗑️ حذف" onPress={() => deleteActivity(a)} /> : null]} />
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


  const renderPending = () => {
    const nothing = !can('participation.review') || pendingReq.length === 0;
    return (
      <>
        <SectionHead title={`الطلبات المعلقة (${pendingCount})`} />
        {nothing ? <Empty text="لا توجد طلبات معلقة 🎉" /> : null}
        {can('participation.review') ? pendingReq.map(r => (
          <Row key={`r${r.id}`} requester={{ name: r.user_name || r.FullName, avatar: r.user_avatar }} icon="🏛️" image={(r.image_url || r.activity_image) ? resolveUrl(r.image_url || r.activity_image) : undefined} title={`${r.FullName} · ${r.ActivityTitle || 'نشاط'}`}
            lines={[r.Talent && `الموهبة: ${r.Talent}`, r.Participation]}
            actions={[
              <GBtn key="a" small label="✔ قبول" onPress={() => reviewRequest(r.id, 'Approved')} />,
              <GBtn key="x" small kind="white" label="✖ رفض" onPress={() => reviewRequest(r.id, 'Rejected')} />,
            ]} />
        )) : null}
      </>
    );
  };


  const content = {
    dashboard: () => <StaffHome go={(k: any) => go(k)} />,
    books: () => <LibraryScreen section="الكتب الورقية" />,
    requests: () => <LibraryScreen section="طلبات الحجز" />,
    loans: () => <LibraryScreen section="الإعارات" initialFilter="late" />,
    notices: () => <LibraryScreen section="الإشعارات" />,
    submissions: () => <SubmissionsPage staff />,
    profile: () => <ProfilePage />,
    projects: () => <ProjectsPage staff />,
    activities: renderActivities, categories: renderCategories, pending: renderPending,
    stats: () => <StatsPage />,
  }[nav]();

  if (loading) {
    return <SafeAreaView style={[st.container, { alignItems: 'center', justifyContent: 'center' }]}><ActivityIndicator size="large" color={S.gold} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={st.container}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* الشريط العلوي: الشعار + البحث + زر الملف الشخصي (يفتح القائمة الواحدة) */}
      <Shell logo={require('../../assets/images/مكتبة .png')} roleLabel="بوابة أمين المكتبة" user={user}
        menu={pages.map(p => ({ key: p.label, label: p.label, badge: p.badge, active: p.active, onPress: p.onPress }))}
        search={search} onSearch={(v) => { setSearch(v); if (v && nav === 'dashboard') setNav('books'); }}
        account={account.map(a => ({ label: a.label, onPress: a.onPress }))} onLogout={logout} onBell={() => go('notices')}
        onLang={toggleLanguage} langLabel={language === 'ar' ? 'English' : 'عربي'}>
        {content}
      </Shell>

      {/* تفاصيل الكتاب */}

      {/* نموذج الكتاب */}

      {/* نموذج المشروع */}

      {/* نموذج النشاط */}
      <ModalBox visible={actModal} onClose={() => setActModal(false)} title={editingActivityId ? "✏️ تعديل نشاط" : "➕ إضافة نشاط"} footer={<GBtn label={saving ? 'جاري النشر...' : 'نشر'} onPress={saving ? undefined : saveActivity} disabled={saving} />}>
        <Field label="عنوان النشاط *" value={aTitle} onChangeText={setATitle} />
        <Field label="الوصف" value={aDesc} onChangeText={setADesc} multiline />
        <Field label="التاريخ (YYYY-MM-DD)" value={aDate} onChangeText={setADate} />
        <Field label="القسم (اختياري)" value={aDept} onChangeText={setADept} />
        <View style={st.fileBox}><GBtn kind="beige" small label={aImage ? '🖼️ تغيير الصورة' : '🖼️ صورة (اختياري)'} onPress={() => pickImg(setAImage)} /></View>
      </ModalBox>

      {/* نموذج القسم */}
      <ModalBox visible={catModal} onClose={() => setCatModal(false)} title={editingCatId ? '✏️ تعديل القسم' : '➕ إضافة قسم'} footer={<GBtn label={saving ? 'جاري الحفظ...' : 'حفظ'} onPress={saving ? undefined : saveCategory} disabled={saving} />}>
        <Field label="اسم القسم *" value={cName} onChangeText={setCName} />
        <View style={st.fileBox}><GBtn kind="beige" small label={cImage ? '🖼️ تغيير الصورة' : '🖼️ صورة (اختياري)'} onPress={() => pickImg(setCImage)} /></View>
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
          <MemberCard member={{ id: user?.id, name: user?.name, email: user?.email, role: user?.role || 'Librarian', qr: myQr, avatar_url: user?.avatar_url }} />
          <View style={{ height: 12 }} />
          <Field label="اسم الموظف" value={profileName} onChangeText={setProfileName} />
          <Field label="البريد الإلكتروني" value={profileEmail} onChangeText={setProfileEmail} keyboardType="email-address" />
          <GBtn kind="beige" label="💾 تحديث البيانات" onPress={saveProfile} />
        </View>
        <GBtn kind="beige" label="إغلاق" onPress={() => setQrModal(false)} />
      </ModalBox>

      {/* قارئ الملفات (ويب) */}
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  container: { flex: 1, backgroundColor: S.bg, ...(Platform.OS === 'web' ? ({ height: '100%', overflow: 'hidden' } as any) : {}) },
  topbar: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#FCF9F3', borderBottomWidth: 1, borderBottomColor: S.border, zIndex: 20 },
  brand: { fontSize: 18, fontWeight: '900', color: S.goldDark },
  searchBox: { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: S.beige, borderRadius: 14, borderWidth: 1, borderColor: S.border, paddingHorizontal: 12 },
  searchInput: { flex: 1, textAlign: 'right', paddingVertical: 9, fontSize: 16, color: S.text },
  profileBtn: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: S.beige, borderWidth: 1, borderColor: S.gold, borderRadius: 24, paddingVertical: 4, paddingHorizontal: 6 },
  profileName: { color: S.goldDark, fontWeight: '800', maxWidth: 120 },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#EBDDC0', borderWidth: 1, borderColor: '#D6B76D', alignItems: 'center', justifyContent: 'center' },
  menu: { position: 'absolute', top: 62, right: 12, width: 320, maxWidth: '92%', maxHeight: '82%', backgroundColor: '#FCF9F3', borderRadius: 20, borderWidth: 1, borderColor: S.border, paddingBottom: 6, zIndex: 50, elevation: 12, shadowColor: '#80633B', shadowOpacity: 0.25, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  menuHead: { alignItems: 'center', padding: 20, backgroundColor: '#F6EFE2', borderTopLeftRadius: 20, borderTopRightRadius: 20, borderBottomWidth: 1, borderBottomColor: S.border },
  menuName: { fontSize: 18, fontWeight: '900', color: S.goldDark, marginTop: 8 },
  menuMail: { fontSize: 14, color: S.muted, marginTop: 2 },
  rolePill: { marginTop: 8, backgroundColor: '#FCF9F3', borderColor: S.gold, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 3 },
  rolePillTxt: { color: S.goldDark, fontWeight: '800', fontSize: 14 },
  menuSection: { fontSize: 14, fontWeight: '900', color: S.muted, textAlign: 'right', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 },
  menuItem: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, marginHorizontal: 10, marginVertical: 2, paddingVertical: 13, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: 'transparent' },
  menuItemOn: { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' },
  menuTxt: { flex: 1, textAlign: 'right', fontWeight: '700', fontSize: 16, color: S.text },
  menuBadge: { minWidth: 26, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 10, backgroundColor: S.beige2, alignItems: 'center' },
  menuBadgeTxt: { fontSize: 13, fontWeight: '900', color: S.goldDark },
  logoutRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, margin: 10, marginTop: 14, padding: 14, borderRadius: 14, backgroundColor: '#F6EFE2', borderWidth: 1, borderColor: '#D4B46A' },
  hero: { backgroundColor: '#F6EFE2', borderWidth: 1, borderColor: '#D4B46A', borderRadius: 20, padding: 20, marginBottom: 14 },
  heroTitle: { color: '#382D20', fontSize: 22, fontWeight: '900', textAlign: 'right' },
  heroSub: { color: '#F1E5CC', marginTop: 4, textAlign: 'right' },
  statsGrid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 10, marginBottom: 14 },
  stat: { flexGrow: 1, flexBasis: 150, backgroundColor: '#FCF9F3', borderRadius: 18, borderWidth: 1, borderColor: S.border, padding: 15, alignItems: 'center', shadowColor: '#8A7658', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 1 },
  statNum: { fontSize: 24, fontWeight: '900', color: S.goldDark, marginTop: 4 },
  statLabel: { fontSize: 15, color: S.muted, fontWeight: '700' },
  panel: { backgroundColor: '#FCF9F3', borderRadius: 20, borderWidth: 1, borderColor: S.border, padding: 16, marginBottom: 14, shadowColor: '#8A7658', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  panelTitle: { fontSize: 18, fontWeight: '900', color: S.goldDark, textAlign: 'right', marginBottom: 10 },
  sectionHead: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  sectionTitle: { fontSize: 18, fontWeight: '900', color: S.goldDark, textAlign: 'right' },
  empty: { alignItems: 'center', padding: 30, backgroundColor: '#FCF9F3', borderRadius: 16, borderWidth: 1, borderColor: S.border },
  rowCard: { flexDirection: 'row-reverse', backgroundColor: '#FCF9F3', borderRadius: 16, borderWidth: 1, borderColor: S.border, padding: 10, marginBottom: 10 },
  categoryCard: { width: 190, maxWidth: '48%', backgroundColor: '#FCF9F3', borderRadius: 18, borderWidth: 1, borderColor: S.border, padding: 10, alignItems: 'center' },
  categoryImage: { width: '100%', height: 126, borderRadius: 13, backgroundColor: S.beige2, marginBottom: 8 },
  departmentIntro: { backgroundColor: '#F6EFE2', borderRadius: 18, borderWidth: 1, borderColor: S.border, padding: 16, marginBottom: 14 },
  departmentIntroTitle: { color: S.goldDark, fontSize: 18, fontWeight: '900', textAlign: 'right' },
  departmentIntroText: { color: S.muted, fontSize: 15, textAlign: 'right', marginTop: 5, lineHeight: 21 },
  departmentCard: { width: 250, maxWidth: '100%', flexGrow: 1, flexBasis: 220, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, padding: 14, backgroundColor: '#FCF9F3', borderRadius: 16, borderWidth: 1, borderColor: S.border },
  departmentIcon: { width: 48, height: 48, borderRadius: 15, backgroundColor: S.beige, borderWidth: 1, borderColor: S.border, alignItems: 'center', justifyContent: 'center' },
  departmentName: { color: S.goldDark, fontSize: 16, fontWeight: '900', textAlign: 'right' },
  departmentHint: { color: S.muted, fontSize: 13, textAlign: 'right', marginTop: 4 },
  departmentMiniChip: { backgroundColor: S.beige, borderColor: S.border, borderWidth: 1, borderRadius: 18, paddingHorizontal: 11, paddingVertical: 8 },
  departmentMiniText: { color: S.goldDark, fontSize: 14, fontWeight: '800', textAlign: 'right' },
  rowThumb: { width: 92, height: 124, borderRadius: 10, backgroundColor: S.beige2 },
  rowTitle: { fontSize: 17, fontWeight: '900', color: S.goldDark, textAlign: 'right' },
  rowLine: { fontSize: 15, color: S.muted, textAlign: 'right', marginTop: 2 },
  coverFrame: { borderRadius: 8, overflow: 'hidden', backgroundColor: S.beige2, borderWidth: 1, borderColor: S.border, shadowColor: '#382D20', shadowOpacity: 0.28, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  ribbon: { position: 'absolute', top: 6, left: 0, backgroundColor: S.goldDark, paddingHorizontal: 8, paddingVertical: 2, borderTopRightRadius: 8, borderBottomRightRadius: 8 },
  ribbonTxt: { color: '#fff', fontSize: 12, fontWeight: '800' },
  dlDot: { position: 'absolute', bottom: 6, right: 6, backgroundColor: '#FCF9F3E6', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  dlDotTxt: { fontSize: 12, fontWeight: '800', color: S.goldDark },
  tileTitle: { fontSize: 15, fontWeight: '900', color: S.text, textAlign: 'center', marginTop: 8 },
  tileAuthor: { fontSize: 13, color: S.muted, textAlign: 'center', marginTop: 2 },
  tileDate: { fontSize: 12, color: S.goldDark, textAlign: 'center', marginTop: 3, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(90,72,36,0.45)', alignItems: 'center', justifyContent: 'center', padding: 14 },
  modalBox: { width: '100%', maxWidth: 560, maxHeight: '92%', backgroundColor: '#FCF9F3', borderRadius: 22, padding: 16, borderWidth: 1, borderColor: S.border },
  modalTitle: { fontSize: 18, fontWeight: '900', color: S.goldDark, textAlign: 'right', marginBottom: 6 },
  closeX: { width: 32, height: 32, borderRadius: 16, backgroundColor: S.beige2, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '800', color: S.goldDark, textAlign: 'right', marginBottom: 4 },
  input: { backgroundColor: '#FCF9F3', borderWidth: 1, borderColor: S.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, color: S.text, textAlign: 'right' },
  chip: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 18, backgroundColor: S.beige, borderWidth: 1, borderColor: S.border },
  chipOn: { backgroundColor: '#F1E5CC', borderColor: '#C9A24A' },
  chipTxt: { fontSize: 14.5, fontWeight: '800', color: S.goldDark },
  fileBox: { marginBottom: 10, gap: 6, alignItems: 'flex-end' },
  barBg: { height: 8, borderRadius: 6, backgroundColor: S.beige2, marginTop: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 6, backgroundColor: S.gold },
  qrFrame: { padding: 12, backgroundColor: '#FCF9F3', borderRadius: 16, borderWidth: 2, borderColor: S.gold },
  languageButton: { backgroundColor: '#F1E5CC', borderWidth: 1, borderColor: '#D6B76D', borderRadius: 12, paddingHorizontal: 11, paddingVertical: 8, marginHorizontal: 6 },
  languageButtonText: { color: '#6F5424', fontSize: 15, fontWeight: '900' },
});