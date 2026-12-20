import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, Camera } from 'expo-camera';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { COLLEGE_PHOTO, LIBRARY_HOURS, LIBRARY_NAME, LIBRARY_PLACE, UNIVERSITY_LOGO } from './brand';
import { SERVER_URL } from '../lib/server';
import { Ionicons } from './icons';

type Go = (key: any) => void;

const ICONS: [RegExp, string][] = [
  [/profile|الملف|person/, 'person-outline'], [/profile|الملف/, 'person-outline'], [/submissions|إضافة|طلبات الإضافة/, 'create-outline'], [/dashboard|home|الرئيسية/, 'grid-outline'], [/stats|إحصائيات|تقارير/, 'bar-chart-outline'],
  [/requests|طلبات/, 'bookmark-outline'], [/loans|متأخر|غرام/, 'alert-circle-outline'], [/scan|مسح|qr/i, 'qr-code-outline'],
  [/activit|أنشطة|الأنشطة|فعاليات/, 'calendar-outline'], [/members|staff|permissions|أعضاء|موظف|صلاحيات/, 'people-outline'],
  [/notices|إشعارات/, 'notifications-outline'], [/categories|أقسام/, 'albums-outline'], [/projects|مشاريع/, 'school-outline'],
  [/audit|سجل/, 'document-text-outline'], [/settings|إعدادات/, 'settings-outline'], [/logout|خروج/, 'log-out-outline'],
  [/paper|books|الكتب|كتب|فهرس|catalog|إعارات|استعارات/, 'book-outline'],
];

export function NavIcon({ id, active, size = 22 }: { id: string; active?: boolean; size?: number }) {
  const name = ICONS.find(([re]) => re.test(id))?.[1] || 'ellipse-outline';
  return <Ionicons name={name} size={size} color={active ? '#B8860B' : '#6B7280'} />;
}

export function useData(paths: string[]) {
  const [user, setUser] = useState<any>(null);
  const [data, setData] = useState<Record<string, any>>({});
  const [message, setMessage] = useState('');
  const api = useCallback(async (path: string, method = 'GET', body?: object) => {
    const res = await fetch(`${SERVER_URL}/api/${path}`, { method, body: body ? JSON.stringify(body) : undefined,
      headers: { Authorization: `Bearer ${user?.token}`, 'Content-Type': 'application/json' } });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'تعذر الاتصال');
    return json;
  }, [user]);
  const load = useCallback(() => {
    if (user) paths.forEach((p) => api(p).then((v) => setData((d) => ({ ...d, [p]: v }))).catch(() => {}));
  }, [user, api]);
  useEffect(() => { AsyncStorage.getItem('userData').then((v) => v && setUser(JSON.parse(v))); }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (path: string, body?: object, method = 'POST'): Promise<boolean> => {
    try { setMessage((await api(path, method, body)).message || 'تم'); load(); return true; } catch (e: any) { setMessage(e.message); return false; }
  };
  const list = (p: string): any[] => (Array.isArray(data[p]) ? data[p] : data[p]?.items || []);
  return { user, data, list, act, message, setMessage, api, load };
}

export const Btn = ({ label, onPress, solid, icon }: { label: string; onPress: () => void; solid?: boolean; icon?: string }) => (
  <TouchableOpacity style={[s.btn, solid && s.solid]} onPress={onPress}>
    {!!icon && <Ionicons name={icon} size={16} color={solid ? '#FFFFFF' : '#8A6A2F'} />}
    <Text style={[s.btnText, solid && s.white]}>{label}</Text>
  </TouchableOpacity>
);

export const Panel = ({ title, children, more }: any) => (
  <View style={s.panel}>
    <View style={s.between}><Text style={s.title}>{title}</Text>{more && <Btn label="عرض الكل" onPress={more} />}</View>
    {children}
  </View>
);

const week = (rows: any[], field: string) => Array.from({ length: 7 }, (_, i) => {
  const day = new Date(Date.now() - (6 - i) * 86400000).toISOString().slice(0, 10);
  return rows.filter((r) => String(r[field] || '').startsWith(day)).length;
});
const date = (v?: string) => (v ? String(v).slice(0, 10) : '—');
const STATUS: any = { Pending: 'قيد المراجعة', Reserved: 'بانتظار التسليم', Borrowed: 'مستعار', Returned: 'مكتمل', Cancelled: 'ملغي', Rejected: 'مرفوض' };

const StatCard = ({ icon, label, value, note, tone = '#B8860B', onPress }: any) => (
  <TouchableOpacity style={s.stat} onPress={onPress}>
    <View style={s.between}>
      <Text style={s.muted}>{label}</Text>
      <View style={s.iconBox}><Ionicons name={icon} size={20} color={tone} /></View>
    </View>
    <Text style={s.value}>{value ?? '—'}</Text>
    {!!note && <Text style={s.muted}>{note}</Text>}
  </TouchableOpacity>
);




const STATUS_TAG: Record<string, string> = { Pending: 'طلب حجز', Reserved: 'بانتظار التسليم', Borrowed: 'مستعار', Returned: 'تم الإرجاع', Cancelled: 'ملغي', Rejected: 'مرفوض' };
const MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const ago = (v?: string) => (v ? (Date.now() - new Date(String(v).replace(' ', 'T')).getTime()) / 86400000 : 1e9);
const imageUri = (u?: string) => (u ? (u.startsWith('http') ? u : SERVER_URL + u) : undefined);

export function ScanFrame({ size = 150 }: { size?: number }) {
  const pattern = [1, 0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1];
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {pattern.map((on, i) => on ? <Rect key={i} x={22 + (i % 7) * 8} y={22 + Math.floor(i / 7) * 8} width={6} height={6} fill="#6E5120" /> : null)}
      <Path d="M8 28V10h18M74 10h18v18M92 72v18H74M26 90H8V72" stroke="#2F8F5B" strokeWidth={4} fill="none" strokeLinecap="round" />
      <Path d="M14 50h72" stroke="#B8860B" strokeWidth={2} />
    </Svg>
  );
}

const Stat = ({ series, ...rest }: any) => <StatCard {...rest} />;

const Alert2 = ({ title, text, tone }: { title: string; text: string; tone: string }) => (
  <View style={[s.line, { borderBottomWidth: 0 }]}>
    <Text style={[s.label, { color: tone }]}>{title}</Text><Text style={s.muted}>{text}</Text>
  </View>
);

export function AdminHome({ go }: { go: Go }) {
  const d = useData(['library/stats', 'loans']);
  const paper = d.data['library/stats'] || {};
  const loans = d.list('loans');
  const months = Array.from({ length: 6 }, (_, i) => {
    const dt = new Date(); dt.setMonth(dt.getMonth() - (5 - i));
    const key = dt.toISOString().slice(0, 7);
    return { label: MONTHS[dt.getMonth()], v: loans.filter((l) => String(l.BorrowedAt || '').startsWith(key)).length };
  });
  const top = Math.max(...months.map((m) => m.v), 1);
  const open = loans.filter((l) => l.Status === 'Pending' || l.Status === 'Reserved').slice(0, 6);
  const late = loans.filter((l) => l.overdue);
  return (
    <View style={s.wrap}>
      <View style={s.row}>
        <Stat icon="library-outline" label="إجمالي الكتب الورقية" value={paper['العناوين']} note={`${paper['النسخ'] ?? 0} نسخة على الرفوف`} onPress={() => go('books')} />
        <Stat icon="time-outline" label="الاستعارات النشطة" value={paper['المستعارة']} note="قيد الاستعارة حالياً" onPress={() => go('loans')} />
        <Stat icon="calendar-outline" label="طلبات حجز معلقة" value={paper['طلبات معلقة']} note="بانتظار الموافقة والتسليم" onPress={() => go('requests')} />
        <Stat icon="alert-circle-outline" label="كتب متأخرة الإرجاع" value={paper['المتأخرة']} note="تجاوزت موعد الإرجاع" onPress={() => go('loans')} />
      </View>
      <View style={s.columns}>
        <View style={s.side}>
          <Panel title="إحصائيات الاستعارات الشهرية">
            <View style={[s.bars, { height: 130 }]}>
              {months.map((m) => (
                <View key={m.label} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                  <Text style={s.muted}>{m.v}</Text>
                  <View style={{ width: '70%', height: Math.max(4, (m.v / top) * 100), backgroundColor: '#C9A44C', borderRadius: 4 }} />
                  <Text style={s.muted}>{m.label}</Text>
                </View>
              ))}
            </View>
          </Panel>
          <Panel title="تنبيهات عاجلة">
            {late.slice(0, 2).map((l) => <Alert2 key={l.id} tone="#A8321F" title="تنبيه متأخرات" text={`${l.Username}: «${l.Title}» متأخر عن موعد الإرجاع.`} />)}
            {open.slice(0, 1).map((l) => <Alert2 key={l.id} tone="#8A6A2F" title="طلب حجز جديد" text={`«${l.Title}» من ${l.Username}.`} />)}
            {!late.length && !open.length && <Text style={s.muted}>لا توجد تنبيهات</Text>}
          </Panel>
        </View>
        <View style={s.main}>
          <Panel title="طلبات الحجز والاستعارة الحديثة" more={() => go('requests')}>
            {open.map((l) => (
              <View key={l.id} style={s.line}>
                <Text style={s.cell}>{l.Username}</Text><Text style={s.wide}>{l.Title}</Text><Text style={s.tag}>{STATUS_TAG[l.Status]}</Text>
                <Text style={s.cell}>{date(l.CreatedAt || l.BorrowedAt)}</Text>
                {l.Status === 'Pending' && <Btn solid label="موافقة" onPress={() => d.act(`loans/${l.id}/approve`)} />}
                {l.Status === 'Pending' && <Btn label="إلغاء" onPress={() => d.act(`loans/${l.id}/reject`)} />}
              </View>
            ))}
            {!open.length && <Text style={s.muted}>لا توجد طلبات</Text>}
          </Panel>
        </View>
      </View>
    </View>
  );
}

export function StaffHome({ go }: { go: Go }) {
  const d = useData(['loans']);
  const [code, setCode] = useState('');
  const [card, setCard] = useState('');
  const [camera, setCamera] = useState(false);
  const loans = d.list('loans');
  const today = new Date().toISOString().slice(0, 10);
  const waiting = loans.filter((l) => l.Status === 'Reserved');
  const late = loans.filter((l) => l.overdue);
  const quickReturn = () => {
    const loan = loans.find((l) => l.Barcode === code.trim() && l.Status === 'Borrowed');
    if (loan) d.act(`loans/${loan.id}/return`); else d.setMessage('لا توجد إعارة بهذا الباركود');
  };
  return (
    <View style={s.wrap}>
      {!!d.message && <Text style={s.label}>{d.message}</Text>}
      <View style={s.row}>
        <Stat icon="swap-horizontal-outline" label="إعارات اليوم" value={loans.filter((l) => date(l.BorrowedAt) === today).length} series={week(loans, 'BorrowedAt')} onPress={() => go('loans')} />
        <Stat icon="calendar-outline" label="طلبات حجز معلقة" value={loans.filter((l) => l.Status === 'Pending').length} onPress={() => go('requests')} />
        <Stat icon="time-outline" label="كتب تم إرجاعها اليوم" value={loans.filter((l) => date(l.ReturnedAt) === today).length} />
        <Stat icon="alert-circle-outline" label="كتب متأخرة عن الإرجاع" value={late.length} onPress={() => go('loans')} />
      </View>
      <View style={s.columns}>
        <View style={s.side}>
          <Panel title="الإعارة والإرجاع السريع بالمسح">
            <View style={{ alignItems: 'center', backgroundColor: '#F6EBD3', borderRadius: 14, padding: 10 }}>
              {camera
                ? <CameraView style={{ width: '100%', height: 200 }} barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'ean8', 'upc_a'] }} onBarcodeScanned={({ data }) => { (data.startsWith('ZU-') ? setCode : setCard)(data); setCamera(false); }} />
                : <ScanFrame size={160} />}
            </View>
            <Btn label="مسح الكتاب أو بطاقة الطالب بالكاميرا" onPress={async () => { if ((await Camera.requestCameraPermissionsAsync()).granted) setCamera(true); }} />
            <TextInput style={s.input} placeholder="رمز بطاقة الطالب" value={card} onChangeText={setCard} />
            <TextInput style={s.input} placeholder="رمز الباركود للكتاب" value={code} onChangeText={setCode} />
            <Btn solid label="تأكيد تسليم كتاب (إعارة)" onPress={() => d.act('loans/lend', { barcode: code, qr: card })} />
            <Btn label="تأكيد إرجاع كتاب (استلام)" onPress={quickReturn} />
          </Panel>
        </View>
        <View style={s.main}>
          <Panel title="طلبات الحجز بانتظار التسليم" more={() => go('requests')}>
            {waiting.slice(0, 6).map((l) => (
              <View key={l.id} style={s.line}>
                <Text style={s.wide}>{l.Title}</Text><Text style={s.cell}>{l.Username}</Text><Text style={s.cell}>{date(l.ReadyUntil)}</Text>
                <Btn solid label="تأكيد التسليم" onPress={() => d.act('loans/lend', { book_id: l.BookID, email: l.Email })} />
              </View>
            ))}
            {!waiting.length && <Text style={s.muted}>لا توجد طلبات بانتظار التسليم</Text>}
          </Panel>
          <Panel title="تنبيه الكتب المتأخرة">
            {late.slice(0, 4).map((l) => (
              <View key={l.id} style={s.line}>
                <Text style={s.wide}>{l.Title}</Text><Text style={s.cell}>{l.Username}</Text>
                <Btn label="إرسال تنبيه" onPress={() => d.act(`loans/${l.id}/alert`, {})} />
              </View>
            ))}
            {!late.length && <Text style={s.muted}>لا توجد كتب متأخرة</Text>}
          </Panel>
        </View>
      </View>
    </View>
  );
}

export function StudentHome({ go }: { go: Go }) {
  const d = useData(['books', 'loans']);
  const [cat, setCat] = useState('الكل');
  const books = d.list('books');
  const mine = d.list('loans').filter((l) => ['Pending', 'Reserved', 'Borrowed'].includes(l.Status));
  const cats = ['الكل', ...Array.from(new Set(books.map((b) => b.CategoryName).filter(Boolean))).slice(0, 8)] as string[];
  const shown = books.filter((b) => cat === 'الكل' || b.CategoryName === cat).slice(0, 4);
  return (
    <View style={s.wrap}>
      {!!d.message && <Text style={s.label}>{d.message}</Text>}
      <View style={s.hero}>
        <Image source={UNIVERSITY_LOGO} style={s.heroLogo} />
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={[s.heading, { color: '#FFFFFF' }]}>بوابة المعرفة والبحث العلمي - مكتبة كلية العلوم</Text>
          <Text style={{ color: '#F3E6C4', fontSize: 16, textAlign: 'right' }}>حجز واستعارة الكتب الورقية، تصفح الرفوف، ومتابعة الاستعارات الشخصية لطلبة الكلية.</Text>
          <View style={s.row}>
            <Text style={s.heroChip}>{books.length} كتاب ورقي</Text>
            <Text style={s.heroChip}>{Math.max(cats.length - 1, 0)} قسماً</Text>
            <Text style={s.heroChip}>{LIBRARY_HOURS}</Text>
          </View>
          <TouchableOpacity style={s.heroBtn} onPress={() => go('الكتب الورقية')}><Text style={{ color: '#6E5120', fontSize: 16 }}>تصفح فهرس الكتب الورقية</Text></TouchableOpacity>
        </View>
      </View>
      <Panel title={`استعاراتي الحالية وحجوزاتي (${mine.length} كتاب)`} more={() => go('الإعارات')}>
        <View style={s.row}>
          {mine.slice(0, 4).map((l) => {
            const total = 14 * 86400000;
            const used = l.BorrowedAt ? Math.min(Math.max((Date.now() - new Date(String(l.BorrowedAt).replace(' ', 'T')).getTime()) / total, 0), 1) : 0;
            const left = l.DueAt ? Math.ceil((new Date(String(l.DueAt).slice(0, 10)).getTime() - Date.now()) / 86400000) : null;
            return (
              <View key={l.id} style={[s.card, { width: '48%' }]}>
                <View style={s.between}><Text style={s.tag}>{l.overdue ? 'متأخر' : STATUS[l.Status]}</Text><Text style={s.label} numberOfLines={1}>{l.Title}</Text></View>
                {!!l.DueAt && <Text style={s.muted}>تاريخ الإرجاع: {date(l.DueAt)}{left !== null ? ` (متبقي ${Math.max(left, 0)} يوم)` : ''}</Text>}
                <View style={s.track}><View style={[s.fill, { width: `${used * 100}%` }]} /></View>
              </View>
            );
          })}
          {!mine.length && <Text style={s.muted}>لا توجد استعارات أو حجوزات حالياً</Text>}
        </View>
      </Panel>
      <Panel title="الكتب المتوفرة في المكتبة (حسب الأقسام والرفوف)" more={() => go('الكتب الورقية')}>
        <ScrollView horizontal><View style={s.row}>{cats.map((c) => <Btn key={c} solid={cat === c} label={c} onPress={() => setCat(c)} />)}</View></ScrollView>
        <View style={s.row}>
          {shown.map((b) => (
            <View key={b.id} style={s.card}>
              {!!b.image_url && <Image style={s.cover} source={{ uri: imageUri(b.image_url) }} />}
              <Text style={s.label} numberOfLines={2}>{b.Title}</Text>
              <Text style={s.muted} numberOfLines={1}>{b.Author}</Text>
              <Text style={s.muted} numberOfLines={2}>رقم الرف: {b.location || 'لم يحدد'}</Text>
              <Text style={s.tag}>{b.on_hold || b.is_reserved ? 'محجوز' : b.is_borrowed ? 'مستعار حالياً' : 'متاح للاستعارة'}</Text>
              <Btn solid={!b.is_borrowed} label={b.is_borrowed ? 'طلب حجز عند التوفر' : 'حجز نسخة'} onPress={() => d.act(`books/${b.id}/reserve`)} />
            </View>
          ))}
        </View>
      </Panel>
      <View style={[s.panel, { flexDirection: 'row-reverse', gap: 12 }]}>
        <Image source={COLLEGE_PHOTO} style={{ width: 150, height: 100, borderRadius: 12 }} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.title}>{LIBRARY_NAME}</Text>
          <Text style={s.muted}>الموقع: {LIBRARY_PLACE}</Text>
          <Text style={s.muted}>أوقات الدوام: {LIBRARY_HOURS}</Text>
        </View>
      </View>
    </View>
  );
}

export function ActivitiesPage() {
  const d = useData(['activities', 'activity-seats']);
  const [texts, setTexts] = useState<Record<number, string>>({});
  return (
    <View style={s.wrap}>
      <Text style={s.heading}>أنشطة وفعاليات المكتبة</Text>
      <Text style={s.muted}>المسابقات وورش العمل والفعاليات الثقافية في المكتبة وسجل حضورك.</Text>
      {!!d.message && <Text style={s.label}>{d.message}</Text>}
      <View style={s.row}>
        {d.list('activities').map((a) => {
          const seats = d.data['activity-seats']?.[a.id];
          const cap = Number(a.Capacity || 0);
          const used = cap && seats != null ? (cap - seats) / cap : 0;
          const pic = imageUri(a.ImageUrl || a.image_url);
          return (
            <View key={a.id} style={[s.card, { width: 300 }]}>
              {pic ? <Image style={[s.cover, { height: 130 }]} source={{ uri: pic }} /> : <View style={[s.cover, { height: 130, backgroundColor: '#F1E1B0' }]} />}
              <Text style={s.tag}>{seats === 0 ? 'اكتملت المقاعد' : 'جاري التسجيل'}</Text>
              <Text style={s.title}>{a.Title || a.title}</Text>
              <Text style={s.muted}>{a.Description || a.description}</Text>
              <Text style={s.muted}>التاريخ: {date(a.ActivityDate || a.date)} | المقاعد المتبقية: {seats ?? 'غير محدودة'}</Text>
              {!!cap && <View style={s.track}><View style={[s.fill, { width: `${used * 100}%` }]} /></View>}
              <TextInput style={s.input} placeholder="اكتب مشاركتك أو موهبتك" value={texts[a.id] || ''} onChangeText={(v) => setTexts({ ...texts, [a.id]: v })} />
              <Btn solid label="تسجيل حضور / مشاركة" onPress={() => d.act(`activities/${a.id}/participate`, { talent: texts[a.id] })} />
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function StatsPage() {
  const d = useData(['loans', 'books']);
  const loans = d.list('loans');
  const books = d.list('books');
  const cat = new Map<number, string>(books.map((b) => [b.id, b.CategoryName || 'غير مصنف']));
  const last30 = loans.filter((l) => ago(l.BorrowedAt) < 30).length;
  const prev30 = loans.filter((l) => ago(l.BorrowedAt) >= 30 && ago(l.BorrowedAt) < 60).length;
  const returned = loans.filter((l) => l.Status === 'Returned');
  const onTime = returned.filter((l) => l.ReturnedAt && l.DueAt && String(l.ReturnedAt) <= String(l.DueAt)).length;
  const byCat: Record<string, number> = {};
  loans.forEach((l) => { const c = cat.get(l.BookID) || 'غير مصنف'; byCat[c] = (byCat[c] || 0) + 1; });
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const months = Array.from({ length: 6 }, (_, i) => {
    const dt = new Date(); dt.setMonth(dt.getMonth() - (5 - i));
    const key = dt.toISOString().slice(0, 7);
    return { label: MONTHS[dt.getMonth()], b: loans.filter((l) => String(l.BorrowedAt || '').startsWith(key)).length, r: loans.filter((l) => String(l.ReturnedAt || '').startsWith(key)).length };
  });
  const top = Math.max(...months.flatMap((m) => [m.b, m.r]), 1);
  const counts: Record<number, number> = {};
  loans.forEach((l) => { counts[l.BookID] = (counts[l.BookID] || 0) + 1; });
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ n, b: books.find((x) => x.id === Number(id)) })).filter((r) => r.b);
  return (
    <View style={s.wrap}>
      <View style={s.between}>
        <Btn solid label="تصدير Excel" onPress={() => Linking.openURL(`${SERVER_URL}/api/reports/loans.xlsx?token=${d.user?.token}`)} />
        <View><Text style={s.heading}>التقارير والإحصائيات</Text><Text style={s.muted}>حركة الاستعارة والكتب الأكثر طلباً ومؤشرات الأداء للمكتبة الورقية</Text></View>
      </View>
      <View style={s.row}>
        <Stat icon="swap-horizontal-outline" label="إجمالي الإعارات الشهرية" value={last30} note={prev30 ? `${last30 >= prev30 ? '+' : ''}${Math.round(((last30 - prev30) / prev30) * 100)}% مقارنة بالشهر السابق` : 'لا توجد بيانات سابقة'} />
        <Stat icon="checkmark-outline" label="نسبة الإرجاع في الموعد" value={`${returned.length ? Math.round((onTime / returned.length) * 100) : 0}%`} note={`${onTime} كتاباً تم إرجاعها في الوقت المحدد`} />
        <Stat icon="school-outline" label="أكثر قسم نشاطاً" value={cats[0]?.[0] || '—'} note={cats[0] ? `${cats[0][1]} إعارة${cats[1] ? ` - يليه ${cats[1][0]}` : ''}` : ''} />
      </View>
      <View style={s.columns}>
        <View style={s.side}>
          <Panel title="الكتب الأكثر استعارة (الأعلى طلباً)">
            {rows.map(({ n, b }) => (
              <View key={b.id} style={s.line}>
                <Text style={s.wide}>{b.Title}</Text><Text style={s.cell}>{b.CategoryName}</Text><Text style={s.cell}>{n} مرة</Text>
                <Text style={s.tag}>{b.is_borrowed ? 'مستعار حالياً' : `متاح (${Math.max((b.copies || 0) - (b.borrowed_count || 0), 0)} نسخة)`}</Text>
              </View>
            ))}
            {!rows.length && <Text style={s.muted}>لا توجد بيانات استعارة بعد</Text>}
          </Panel>
        </View>
        <View style={s.main}>
          <Panel title={`معدل الاستعارات الشهرية (حركة الإعارة والإرجاع ${new Date().getFullYear()})`}>
            <View style={[s.bars, { height: 190 }]}>
              {months.map((m) => (
                <View key={m.label} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
                    <View style={{ width: 22, height: Math.max(4, (m.b / top) * 150), backgroundColor: '#B8860B', borderRadius: 4 }} />
                    <View style={{ width: 22, height: Math.max(4, (m.r / top) * 150), backgroundColor: '#8A6A2F', borderRadius: 4 }} />
                  </View>
                  <Text style={s.muted}>{m.b}/{m.r}</Text><Text style={s.muted}>{m.label}</Text>
                </View>
              ))}
            </View>
            <Text style={s.muted}>■ الكتب المستعارة    ■ الكتب المرتجعة</Text>
          </Panel>
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  cover: { width: '100%', height: 130, borderRadius: 10, backgroundColor: '#F6EFE2' },
  heroChip: { color: '#F3E6C4', fontSize: 14, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  wrap: { gap: 14, paddingBottom: 16 },
  heading: { fontSize: 24, fontWeight: '600', color: '#382D20', textAlign: 'right' },
  title: { fontSize: 20, fontWeight: '600', color: '#382D20', textAlign: 'right' },
  label: { fontSize: 16, fontWeight: '400', color: '#382D20', textAlign: 'right' },
  muted: { color: '#6B7280', fontSize: 14, textAlign: 'right' },
  tiny: { color: '#6B7280', fontSize: 12, textAlign: 'center' },
  late: { color: '#B23A2A', fontSize: 14, textAlign: 'right' },
  value: { fontSize: 30, fontWeight: '600', color: '#382D20', textAlign: 'right' },
  row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  between: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  columns: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 14 },
  main: { flexGrow: 3, flexBasis: 420, gap: 14 },
  side: { flexGrow: 1, flexBasis: 300, gap: 14 },
  stat: { flexGrow: 1, flexBasis: 220, backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 16, padding: 16, gap: 6 },
  iconBox: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#F8EDCF', alignItems: 'center', justifyContent: 'center' },
  panel: { backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 16, padding: 16, gap: 10 },
  head: { flexDirection: 'row-reverse', gap: 8, backgroundColor: '#F8EFD8', borderRadius: 8, padding: 8 },
  headCell: { flex: 1, color: '#6B5D49', fontSize: 14, textAlign: 'right' },
  line: { flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderColor: '#F1E7D2' },
  cell: { width: 110, color: '#382D20', fontSize: 14, textAlign: 'right' },
  wide: { flex: 1, minWidth: 140, color: '#382D20', fontSize: 16, textAlign: 'right' },
  tag: { alignSelf: 'flex-end', backgroundColor: '#F6EBCB', color: '#7A5C26', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 2, fontSize: 13, overflow: 'hidden' },
  btn: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: '#C9A44C', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: '#FFFDF9' },
  solid: { backgroundColor: '#B8860B', borderColor: '#B8860B' },
  btnText: { color: '#8A6A2F', fontSize: 15, textAlign: 'center' },
  white: { color: '#FFFFFF' },
  input: { borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 10, padding: 10, fontSize: 16, textAlign: 'right', backgroundColor: '#FFFDF9' },
  barsRow: { flexDirection: 'row-reverse', alignItems: 'flex-end', gap: 8 },
  barGroup: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
  scanBox: { alignItems: 'center', justifyContent: 'center', height: 190, borderRadius: 14, backgroundColor: '#F3EBDA' },
  hero: { flexDirection: 'row-reverse', alignItems: 'center', gap: 18, padding: 24, borderRadius: 20, backgroundColor: '#b89759', borderWidth: 2, borderColor: '#c9ab66' },
  heroLogo: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#FFFFFF' },
  heroTitle: { fontSize: 24, color: '#FFFFFF', textAlign: 'right' },
  heroText: { fontSize: 16, color: '#F3E6C4', textAlign: 'right' },
  heroBtn: { alignSelf: 'flex-end', backgroundColor: '#F6EBCB', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 18 },
  heroBtnText: { color: '#6E5120', fontSize: 16 },
  chips: { flexDirection: 'row-reverse', gap: 8, flexWrap: 'wrap' },
  chip: { backgroundColor: '#F6EBCB', color: '#6E5120', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 4, fontSize: 14, overflow: 'hidden' },
  chipOn: { backgroundColor: '#B8860B', color: '#FFFFFF' },
  loanCard: { flexGrow: 1, flexBasis: 320, backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 14, padding: 14, gap: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: '#F1E7D2' },
  fill: { height: 8, borderRadius: 4, backgroundColor: '#C9A44C' },
  card: { flexGrow: 1, flexBasis: 230, maxWidth: 300, backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 14, padding: 12, gap: 8 },
  mini: { width: 56, height: 80, borderRadius: 6, backgroundColor: '#F1E7D2' },
  activity: { flexGrow: 1, flexBasis: 280, maxWidth: 360, backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 16, overflow: 'hidden' },
  activityImg: { width: '100%', height: 130 },
});