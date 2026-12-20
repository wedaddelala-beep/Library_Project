import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SERVER_URL } from '../lib/server';
import { Sheet } from '../app/library';
import { COLLEGE_LOGO, UNIVERSITY_LOGO } from './brand';
import { Btn, Panel, useData } from './dashboards';
import { QRCode } from './qr-code';

export const DEPARTMENTS: [string, string][] = [
  ['قسم علم التقنية الحيوية', 'https://bio.scz.uoz.edu.ly/ar'], ['قسم علم النبات', 'https://bot.scz.uoz.edu.ly/ar'],
  ['قسم الكيمياء', 'https://ch.scz.uoz.edu.ly/ar'], ['قسم علم الحاسوب', 'https://cosz.scz.uoz.edu.ly/ar'],
  ['قسم علم البيئة', 'https://eco.scz.uoz.edu.ly/ar'], ['قسم الجيولوجيا', 'https://geo.scz.uoz.edu.ly/ar'],
  ['قسم الرياضيات', 'https://ma.scz.uoz.edu.ly/ar'], ['قسم الأحياء الدقيقة', 'https://mic.scz.uoz.edu.ly/ar'],
  ['قسم الفيزياء', 'https://ph.scz.uoz.edu.ly/ar'], ['قسم الإحصاء', 'https://sta.scz.uoz.edu.ly/ar'],
  ['قسم علم الحيوان', 'https://zoo.scz.uoz.edu.ly/ar'],
];

async function uploadImage(token: string): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
  if (picked.canceled) return null;
  const body = new FormData();
  const file = picked.assets[0];
  if (Platform.OS === 'web') body.append('file', await (await fetch(file.uri)).blob(), 'image.jpg');
  else body.append('file', { uri: file.uri, name: 'image.jpg', type: 'image/jpeg' } as any);
  const res = await fetch(`${SERVER_URL}/api/upload`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body });
  return res.ok ? (await res.json()).url : null;
}

const Field = ({ label, value, onChange }: { label: string; value?: string; onChange: (v: string) => void }) => (
  <TextInput style={s.input} placeholder={label} value={value || ''} onChangeText={onChange} />
);
const imageUri = (u?: string) => (u ? (u.startsWith('http') ? u : SERVER_URL + u) : undefined);

export function CategoriesPage({ staff, onOpen }: { staff: boolean; onOpen: (name: string) => void }) {
  const d = useData(['categories']);
  const [form, setForm] = useState<any>(null);
  const [sure, setSure] = useState(0);
  const save = async () => {
    await d.act(form.id ? `categories/${form.id}` : 'categories', { name: form.name, image_url: form.image_url }, form.id ? 'PUT' : 'POST');
    setForm(null);
  };
  return (
    <View style={s.wrap}>
      <View style={s.row}>
        <Text style={s.title}>أقسام المكتبة</Text>
        {staff && <Btn solid label="إضافة قسم" onPress={() => setForm({})} />}
      </View>
      {!!d.message && <Text style={s.note}>{d.message}</Text>}
      <View style={s.grid}>
        {d.list('categories').map((c) => (
          <View key={c.id} style={s.card}>
            <TouchableOpacity onPress={() => onOpen(c.Name)}>
              {c.image_url ? <Image style={s.cover} source={{ uri: imageUri(c.image_url) }} /> : <View style={s.cover} />}
              <Text style={s.cardTitle}>{c.Name}</Text>
              <Text style={s.muted}>{c.books_count} كتاباً</Text>
            </TouchableOpacity>
            {staff && (
              <View style={s.row}>
                <Btn label="تعديل" onPress={() => setForm({ id: c.id, name: c.Name, image_url: c.image_url })} />
                <Btn label={sure === c.id ? 'تأكيد الحذف' : 'حذف'} onPress={() => (sure === c.id ? d.act(`categories/${c.id}`, undefined, 'DELETE') : setSure(c.id))} />
              </View>
            )}
          </View>
        ))}
      </View>
      {!!form && (
        <Sheet title={form.id ? 'تعديل القسم' : 'إضافة قسم'} onClose={() => setForm(null)}>
          <Field label="اسم القسم" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
          <View style={s.row}>
            <Btn label={form.image_url ? 'تغيير الصورة' : 'إضافة صورة'} onPress={async () => { const u = await uploadImage(d.user.token); if (u) setForm({ ...form, image_url: u }); }} />
            <Btn solid label="حفظ" onPress={save} />
          </View>
        </Sheet>
      )}
    </View>
  );
}

export function ProjectsPage({ staff }: { staff: boolean }) {
  const d = useData(['projects', 'categories']);
  const [dept, setDept] = useState('');
  const [form, setForm] = useState<any>(null);
  const [err, setErr] = useState('');
  const [sure, setSure] = useState(0);
  const cats: string[] = d.list('categories').map((c: any) => c.Name);
  const items = d.list('projects').filter((p) => !dept || p.Department === dept);
  const siteOf = (name: string) => DEPARTMENTS.find(([n]) => n === name || name.replace(/^قسم\s*/, '') === n.replace(/^قسم\s*/, ''))?.[1];
  const save = async () => {
    if (!form.title?.trim()) return setErr('عنوان المشروع مطلوب');
    if (!form.department) return setErr('اختر القسم');
    setErr('');
    if (await d.act(form.id ? `projects/${form.id}` : 'projects', form, form.id ? 'PUT' : 'POST')) setForm(null);
    else setErr('تعذر حفظ المشروع، تحقق من البيانات والصلاحيات');
  };
  return (
    <View style={s.wrap}>
      <View style={s.row}>
        <Text style={s.title}>مشاريع التخرج</Text>
        {staff && <Btn solid label="إضافة مشروع" onPress={() => { setErr(''); setForm({ department: cats[0] || '' }); }} />}
      </View>
      {!!d.message && <Text style={s.note}>{d.message}</Text>}
      <ScrollView horizontal><View style={s.row}>
        <Btn solid={!dept} label="كل الأقسام" onPress={() => setDept('')} />
        {cats.map((name) => <Btn key={name} solid={dept === name} label={name} onPress={() => setDept(name)} />)}
      </View></ScrollView>
      {items.map((p) => (
        <Panel key={p.id} title={p.Title}>
          {p.image_url ? <Image style={s.cover} source={{ uri: imageUri(p.image_url) }} resizeMode="cover" /> : null}
          <Text style={s.muted}>{p.Department} | الطلبة: {p.Students || '—'} | المشرف: {p.Supervisor || '—'} | السنة: {p.Year || '—'}</Text>
          <Text style={s.muted}>مكان النسخة الورقية: {p.Location || 'لم يحدد'}</Text>
          {staff && (
            <View style={s.row}>
              <Btn label="تعديل" onPress={() => { setErr(''); setForm({ id: p.id, title: p.Title, department: p.Department, students: p.Students, supervisor: p.Supervisor, year: p.Year, location: p.Location, image_url: p.image_url }); }} />
              <Btn label={sure === p.id ? 'تأكيد الحذف' : 'حذف'} onPress={() => (sure === p.id ? d.act(`projects/${p.id}`, undefined, 'DELETE') : setSure(p.id))} />
            </View>
          )}
        </Panel>
      ))}
      {!items.length && <Text style={s.muted}>لا توجد مشاريع</Text>}
      {!!dept && !!siteOf(dept) && <Btn label="موقع القسم" onPress={() => Linking.openURL(siteOf(dept)!)} />}
      {!!form && (
        <Sheet title={form.id ? 'تعديل المشروع' : 'إضافة مشروع تخرج'} onClose={() => setForm(null)}>
          {!!err && <Text style={[s.note, { color: '#B42318' }]}>{err}</Text>}
          <ScrollView horizontal><View style={s.row}>
            {cats.map((name) => <Btn key={name} solid={form.department === name} label={name} onPress={() => setForm({ ...form, department: name })} />)}
          </View></ScrollView>
          <Field label="عنوان المشروع" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <Field label="أسماء الطلبة" value={form.students} onChange={(v) => setForm({ ...form, students: v })} />
          <Field label="المشرف" value={form.supervisor} onChange={(v) => setForm({ ...form, supervisor: v })} />
          <Field label="السنة" value={form.year} onChange={(v) => setForm({ ...form, year: v })} />
          <Field label="مكان النسخة الورقية (الرف)" value={form.location} onChange={(v) => setForm({ ...form, location: v })} />
          {form.image_url ? <Image style={s.cover} source={{ uri: imageUri(form.image_url) }} resizeMode="cover" /> : null}
          <Btn label={form.image_url ? 'تغيير الصورة' : 'إضافة صورة'} onPress={async () => { const u = await uploadImage(d.user.token); if (u) setForm({ ...form, image_url: u }); }} />
          <Btn solid label="حفظ" onPress={save} />
        </Sheet>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  cols: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 14 },
  cardBox: { flex: 1, minWidth: 260, backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#E3CC93', borderRadius: 16, padding: 16, gap: 10, alignItems: 'center' },
  cardTitle: { fontSize: 18, color: '#7A5C26', textAlign: 'center' },
  mini: { width: 40, height: 40, borderRadius: 20 },
  wrap: { gap: 12 },
  row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 12 },
  title: { fontSize: 24, color: '#382D20', textAlign: 'right' },
  note: { fontSize: 16, color: '#8A6A2F', textAlign: 'right' },
  muted: { fontSize: 14, color: '#6B7280', textAlign: 'right' },
  card: { width: 190, backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 14, padding: 10, gap: 6 },
  cover: { width: '100%', height: 110, borderRadius: 10, backgroundColor: '#F6EFE2' },
  input: { borderWidth: 1, borderColor: '#EAD9AE', borderRadius: 10, padding: 10, fontSize: 16, textAlign: 'right', backgroundColor: '#FFFDF9' },
  perm: { flexDirection: 'row-reverse', justifyContent: 'space-between', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#EAD9AE', backgroundColor: '#FFFDF9' },
});

export function ProfilePage() {
  const d = useData(['me/qr']);
  const u = d.user || {};
  const [name, setName] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState('');
  const form = { name: name ?? u.name ?? '', email: email ?? u.email ?? '' };
  const send = async (path: string, method: string, body: object) => {
    const res = await fetch(`${SERVER_URL}/api/${path}`, { method, headers: { Authorization: `Bearer ${u.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || 'تعذر التنفيذ');
    return json;
  };
  const save = async (extra: object = {}) => {
    try {
      const body = { ...form, ...extra };
      await send('me/profile', 'PUT', body);
      await AsyncStorage.setItem('userData', JSON.stringify({ ...u, ...body }));
      setMsg('تم حفظ التعديلات، أعد تحميل الصفحة لتظهر في الترويسة');
    } catch (e: any) { setMsg(e.message); }
  };
  const roleLabel = ({ admin: 'مدير المكتبة', librarian: 'أمين المكتبة', student: 'طالب' } as any)[String(u.role).toLowerCase()] || u.role;
  return (
    <View style={s.wrap}>
      <Text style={s.title}>الملف الشخصي والإعدادات</Text>
      {!!msg && <Text style={s.note}>{msg}</Text>}
      <View style={s.cols}>
        <View style={s.cardBox}>
          <View style={s.row}>
            <Image source={UNIVERSITY_LOGO} style={s.mini} />
            <Text style={s.cardTitle}>بطاقة الهوية الرقمية - مكتبة كلية العلوم</Text>
            <Image source={COLLEGE_LOGO} style={s.mini} />
          </View>
          <QRCode value={d.data['me/qr']?.qr || ' '} size={170} />
          <Text style={s.cardTitle}>{form.name}</Text>
          <Text style={s.muted}>{form.email}</Text>
          <Text style={s.muted}>{roleLabel}</Text>
        </View>
        <View style={[s.cardBox, { flex: 2, alignItems: 'stretch' }]}>
          <Text style={s.cardTitle}>تحديث البيانات الشخصية</Text>
          <Field label="الاسم الكامل" value={form.name} onChange={setName} />
          <Field label="البريد الإلكتروني" value={form.email} onChange={setEmail} />
          <View style={s.row}>
            <Btn solid label="حفظ التعديلات" onPress={() => save()} />
            <Btn label="تغيير الصورة الشخصية" onPress={async () => { const url = await uploadImage(u.token); if (url) save({ avatar_url: url }); }} />
          </View>
          <Text style={s.cardTitle}>تغيير كلمة المرور</Text>
          <Btn label="إرسال رمز التحقق" onPress={async () => { try { await send('password/request-code', 'POST', { email: form.email }); setMsg('تم إرسال الرمز'); } catch (e: any) { setMsg(e.message); } }} />
          <Field label="رمز التحقق" value={code} onChange={setCode} />
          <Field label="كلمة المرور الجديدة" value={pw} onChange={setPw} />
          <Btn solid label="تغيير كلمة المرور" onPress={async () => { try { await send('users/change-password', 'PUT', { code, new_password: pw }); setMsg('تم تغيير كلمة المرور'); setCode(''); setPw(''); } catch (e: any) { setMsg(e.message); } }} />
        </View>
      </View>
    </View>
  );
}

export function SubmissionsPage({ staff }: { staff: boolean }) {
  const d = useData(['submissions', 'categories']);
  const [form, setForm] = useState<any>({ kind: 'book' });
  const choices = d.list('categories').map((c) => c.Name);
  const send = async () => {
    await d.act('submissions', { ...form, cover_url: form.cover_url }, 'POST');
    setForm({ kind: form.kind });
  };
  const tone: any = { Pending: 'قيد المراجعة', Approved: 'مقبول - بانتظار التسليم', Rejected: 'مرفوض', Delivered: 'تم التسليم والإضافة' };
  return (
    <View style={s.wrap}>
      <Text style={s.title}>{staff ? 'طلبات إضافة الكتب والمشاريع' : 'إضافة كتاب أو مشروع تخرج ورقي'}</Text>
      {!!d.message && <Text style={s.note}>{d.message}</Text>}
      {!staff && (
        <Panel title="طلب جديد">
          <View style={s.row}>
            <Btn solid={form.kind === 'book'} label="كتاب ورقي" onPress={() => setForm({ ...form, kind: 'book', department: '' })} />
            <Btn solid={form.kind === 'project'} label="مشروع تخرج" onPress={() => setForm({ ...form, kind: 'project', department: '' })} />
          </View>
          <Field label="العنوان" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
          <Field label={form.kind === 'project' ? 'أسماء الطلبة' : 'المؤلف'} value={form.author} onChange={(v) => setForm({ ...form, author: v })} />
          <Field label="تاريخ الإصدار (مثال 2024-05-01)" value={form.issue_date} onChange={(v) => setForm({ ...form, issue_date: v })} />
          <ScrollView horizontal><View style={s.row}>{choices.map((n: string) => <Btn key={n} solid={form.department === n} label={n} onPress={() => setForm({ ...form, department: n })} />)}</View></ScrollView>
          <View style={s.row}>
            <Btn label={form.cover_url ? 'تغيير الغلاف' : 'إضافة غلاف'} onPress={async () => { const u = await uploadImage(d.user.token); if (u) setForm({ ...form, cover_url: u }); }} />
            <Btn solid label="إرسال الطلب" onPress={send} />
          </View>
        </Panel>
      )}
      {d.list('submissions').map((r) => (
        <Panel key={r.id} title={`${r.Kind === 'project' ? 'مشروع' : 'كتاب'}: ${r.Title}`}>
          <Text style={s.muted}>{r.Author || '—'} | {r.Department || '—'} | {String(r.IssueDate || '—')} | {tone[r.Status]}{staff ? ` | ${r.Username}` : ''}</Text>
          {staff && r.Status === 'Pending' && (
            <View style={s.row}>
              <Btn solid label="قبول" onPress={() => d.act(`submissions/${r.id}/approve`)} />
              <Btn label="رفض" onPress={() => d.act(`submissions/${r.id}/reject`)} />
            </View>
          )}
          {staff && r.Status === 'Approved' && (
            <View style={s.row}>
              <Btn solid label="تم التسليم" onPress={() => d.act(`submissions/${r.id}/deliver`)} />
            </View>
          )}
        </Panel>
      ))}
    </View>
  );
}