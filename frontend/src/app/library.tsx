import { Ionicons } from '../components/icons';
import { QRCode } from '../components/qr-code';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, Modal, Image, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { CameraView, Camera } from 'expo-camera';
import { SERVER_URL } from '../lib/server';

const STATUS: any = { Pending: 'قيد المراجعة', Reserved: 'محجوز', Borrowed: 'مستعار', Returned: 'تم الإرجاع', Cancelled: 'ملغي', Rejected: 'مرفوض' };
const TONE: any = { Pending: '#B7791F', Reserved: '#8A6420', Borrowed: '#2F6B45', Returned: '#6B5D49', Cancelled: '#9A8F7D', Rejected: '#A8321F' };
const day = (v?: string) => (v ? v.slice(0, 10) : '—');

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: any }) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet}>
          <View style={s.sheetHead}>
            <Text style={s.sheetTitle}>{title}</Text>
            <TouchableOpacity onPress={onClose} style={s.closeBtn}><Ionicons name="close" size={22} color="#8A6A2F" /></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ gap: 8 }}>{children}</ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export default function LibraryScreen({ section, initialFilter, initialCategory }: { section?: string; initialFilter?: string; initialCategory?: string }) {
  const [boxWidth, setBoxWidth] = useState(0);
  const [user, setUser] = useState<any>(null);
  const [tab, setTab] = useState(section || 'الكتب الورقية');
  const [books, setBooks] = useState<any[]>([]);
  const [loans, setLoans] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(initialCategory || 'الكل');
  const [input, setInput] = useState('');
  const [message, setMessage] = useState('');
  const [filter, setFilter] = useState(initialFilter || 'all');
  const [barcode, setBarcode] = useState('');
  const [qr, setQr] = useState('');
  const [scan, setScan] = useState<'' | 'qr' | 'barcode' | 'any' | 'isbn'>('');
  const [lend, setLend] = useState<any>(null);
  const [copyFor, setCopyFor] = useState<any>(null);
  const [info, setInfo] = useState<any>(null);
  const [isbn, setIsbn] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mine, setMine] = useState<Record<string, number>>({});
  const { width: screenWidth } = useWindowDimensions();
  const width = boxWidth || screenWidth;
  const [stats, setStats] = useState<Record<string, number>>({});
  const [form, setForm] = useState<any>(null);
  const admin = String(user?.role).toLowerCase() === 'admin';
  const staff = ['admin', 'librarian'].includes(String(user?.role).toLowerCase());

  const api = useCallback(async (path: string, method = 'GET', body?: object) => {
    const res = await fetch(`${SERVER_URL}/api/${path}`, {
      method,
      headers: { Authorization: `Bearer ${user.token}`, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'تعذر الاتصال');
    return data;
  }, [user]);

  const load = useCallback(async () => {
    if (!user) return;
    try {
      const [b, l, n] = await Promise.all([api('books'), api('loans'), api('me/notifications')]);
      setMine(await api('me/ratings'));
      if (['admin', 'librarian'].includes(String(user.role).toLowerCase())) setStats(await api('library/stats'));
      setBooks(b); setLoans(l); setNotes(n.items);
    } catch (e: any) { setMessage(e.message); }
  }, [user, api]);

  useEffect(() => {
    AsyncStorage.getItem('userData').then((s) => (s ? setUser(JSON.parse(s)) : router.replace('/')));
  }, []);
  useEffect(() => { load(); const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);


  const openScanner = async (target: 'qr' | 'barcode' | 'any' | 'isbn') => {
    const { granted } = await Camera.requestCameraPermissionsAsync();
    if (granted) setScan(target); else setMessage('يلزم السماح باستخدام الكاميرا');
  };

  const act = async (path: string, body?: object, method = 'POST') => {
    try { setMessage((await api(path, method, body)).message); load(); } catch (e: any) { setMessage(e.message); }
  };

  const button = (label: string, onPress: () => void) => (
    <TouchableOpacity style={s.btn} onPress={onPress}><Text style={s.btnText}>{label}</Text></TouchableOpacity>
  );

  const digital = false;
  const categories = ['الكل', ...new Set(books.map((b) => b.CategoryName).filter(Boolean))] as string[];
  const shown = books.filter((b) =>
    (category === 'الكل' || b.CategoryName === category) &&
    `${b.Title} ${b.Author}`.includes(query));
  const isBookTab = tab === 'الكتب الورقية';
  const data = tab === 'الإحصائيات' ? [] : tab === 'طلبات الحجز' ? loans.filter((l) => l.Status === 'Pending' || l.ExtendRequested) : isBookTab ? shown : tab === 'الإشعارات' ? notes : loans.filter((l) => filter === 'all' || (filter === 'late' ? l.overdue : l.Status === filter));
  const unread = notes.filter((n) => !n.IsRead).length;

  const image = (b: any) => ({ uri: b.image_url?.startsWith('http') ? b.image_url : SERVER_URL + b.image_url });

  const rate = async (id: number, rating: number) => {
    try { await api(`books/${id}/rate`, 'POST', { rating }); setMessage('تم حفظ تقييمك'); load(); } catch (e: any) { setMessage(e.message); }
  };

  const renderPaper = (b: any) => {
    const canRate = !staff && loans.some((l) => l.BookID === b.id && ['Reserved', 'Borrowed', 'Returned'].includes(l.Status));
    const stars = Math.round(Number(mine[b.id] || b.avg_rating || 0));
    return (
      <View style={[s.paper, { width: (width - 24) / columns - 10 }]}>
        <View>
          {b.image_url ? <Image style={s.paperCover} source={image(b)} /> : <View style={s.paperCover} />}
          <Text style={[s.badge, (b.is_reserved || b.on_hold) && s.badgeHold, b.is_borrowed && s.badgeOut]}>{b.copies === 0 ? 'بانتظار تسليم النسخة' : b.on_hold ? 'محجوز' : b.is_borrowed ? 'تم استعارته' : b.is_reserved ? 'محجوز' : 'متوفر'}</Text>
        </View>
        <Text style={s.paperTitle} numberOfLines={2}>{b.Title}</Text>
        <Text style={s.paperText} numberOfLines={1}>{b.Author}</Text>
        <View style={s.place}>
          <Text style={s.placeText}>القسم: {b.CategoryName || '—'}</Text>
          <Text style={s.placeText}>الرف: {b.location || 'لم يحدد'}</Text>
        </View>
        <View style={s.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity key={n} disabled={!canRate} onPress={() => rate(b.id, n)}>
              <Text style={s.star}>{n <= stars ? '' : ''}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {!staff && !b.on_hold && (loans.some((l) => l.BookID === b.id && l.Status === 'Pending')
          ? <Text style={s.paperText}>طلبك قيد المراجعة</Text>
          : button('طلب استعارة', () => act(`books/${b.id}/reserve`)))}
        {staff && button('التفاصيل', () => api(`books/${b.id}/details`).then(setInfo).catch((e) => setMessage(e.message)))}
        {staff && button('إعارة', () => setLend(b))}
        {staff && button('تعديل', () => { setConfirmDelete(false); setForm({ id: b.id, title: b.Title, author: b.Author, category: b.CategoryName, location: b.location, image_url: b.image_url }); })}
        {staff && button('نسخة و ISBN', () => { setIsbn(b.ISBN || ''); setCopyFor(b); })}
        {admin && button(b.on_hold ? 'إلغاء الحجز الإداري' : 'جعله محجوزاً', () => act(`books/${b.id}/hold`, {}, 'PUT'))}
      </View>
    );
  };

  const pickImage = async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });
    if (picked.canceled) return;
    const file = picked.assets[0];
    const body = new FormData();
    if (Platform.OS === 'web') body.append('file', await (await fetch(file.uri)).blob(), 'cover.jpg');
    else body.append('file', { uri: file.uri, name: 'cover.jpg', type: 'image/jpeg' } as any);
    const res = await fetch(`${SERVER_URL}/api/upload`, { method: 'POST', headers: { Authorization: `Bearer ${user.token}` }, body });
    const data = await res.json();
    if (res.ok) setForm((f: any) => ({ ...f, image_url: data.url })); else setMessage(data.error);
  };

  const saveBook = async () => {
    try {
      await api(form.id ? `books/${form.id}/paper` : 'books/paper', form.id ? 'PUT' : 'POST', form);
      setForm(null); setMessage('تم حفظ الكتاب'); load();
    } catch (e: any) { setMessage(e.message); }
  };

  const renderLoan = (l: any) => {
    const tone = l.overdue ? '#A8321F' : TONE[l.Status];
    const left = l.DueAt ? Math.ceil((new Date(l.DueAt.slice(0, 10)).getTime() - Date.now()) / 86400000) : 0;
    return (
      <View style={s.loan}>
        <View style={s.loanHead}>
          <Text style={s.loanTitle}>{l.Title}</Text>
          <Text style={[s.pill, { backgroundColor: tone }]}>{l.overdue ? 'متأخر' : STATUS[l.Status]}</Text>
        </View>
        {staff && <Text style={s.text}>{l.Username} — {l.Email}</Text>}
        {!!l.BorrowedAt && (
          <View style={s.dates}>
            {[['الاستعارة', l.BorrowedAt], ['الاسترداد', l.DueAt], ['الإرجاع', l.ReturnedAt]].map(([label, v]) => (
              <View key={label}><Text style={s.paperText}>{label}</Text><Text style={s.date}>{day(v)}</Text></View>
            ))}
          </View>
        )}
        {l.Status === 'Borrowed' && !l.overdue && <Text style={s.text}>المتبقي: {Math.max(left, 0)} يوم</Text>}
        {l.Status === 'Reserved' && <Text style={s.text}>استلم الكتاب قبل {day(l.ReadyUntil)}</Text>}
        {!!l.ExtendRequested && <Text style={s.late}>طلب تمديد بانتظار الموافقة</Text>}
        {Number(l.fine) > 0 && <Text style={s.late}>الغرامة: {l.fine} د.ل {l.FinePaid ? '(مسددة)' : ''}</Text>}
        <View style={s.row}>
          {staff && l.Status === 'Pending' && button('موافقة', () => act(`loans/${l.id}/approve`))}
          {staff && l.Status === 'Pending' && button('رفض', () => act(`loans/${l.id}/reject`))}
          {staff && l.Status === 'Reserved' && button('تسليم الكتاب', () => act('loans/lend', { book_id: l.BookID, email: l.Email }))}
          {staff && l.Status === 'Borrowed' && button('تأكيد الإرجاع', () => act(`loans/${l.id}/return`))}
          {staff && l.Status === 'Borrowed' && button('إرجاع تالف', () => act(`loans/${l.id}/return`, { condition: 'تالف' }))}
          {staff && l.Status === 'Borrowed' && button('مفقود', () => act(`loans/${l.id}/return`, { condition: 'مفقود' }))}
          {staff && l.Status === 'Borrowed' && button('إرسال تنبيه', () => act(`loans/${l.id}/alert`, { message: input }))}
          {staff && l.Status === 'Returned' && Number(l.fine) > 0 && !l.FinePaid && button('تسديد الغرامة', () => act(`loans/${l.id}/pay`))}
          {!staff && l.Status === 'Borrowed' && !l.overdue && !l.ExtendRequested && button('طلب تمديد', () => act(`loans/${l.id}/extend`))}
          {staff && l.Status === 'Borrowed' && button(l.ExtendRequested ? 'قبول التمديد بالتاريخ' : 'تعديل التاريخ', () => act(`loans/${l.id}/setdue`, { date: input }))}
          {staff && !!l.ExtendRequested && button('رفض التمديد', () => act(`loans/${l.id}/noextend`))}
          {['Pending', 'Reserved'].includes(l.Status) && button('إلغاء الطلب', () => act(`loans/${l.id}/cancel`))}
        </View>
      </View>
    );
  };

  const paper = tab === 'الكتب الورقية';
  const columns = paper ? Math.max(2, Math.floor(width / 200)) : 1;

  const renderRow = (item: any) => paper ? renderPaper(item) : ['الإعارات', 'طلبات الحجز'].includes(tab) ? renderLoan(item) : (
          <View style={[s.card, s.info]}>
            <Text style={s.title}>{item.IsRead ? '' : '● '}{item.Title}</Text>
            <Text style={s.text}>{item.Body}</Text>
            <Text style={s.text}>{day(item.CreatedAt)}</Text>
          </View>
        );

  if (!user) return null;
  return (
    <View style={section ? s.embedded : s.page} onLayout={(e) => setBoxWidth(e.nativeEvent.layout.width)}>
      {!section && (<>
      <Text style={s.header}>منظومة لإدارة مكتبة كلية العلوم - جامعة الزنتان</Text>
      <ScrollView horizontal style={s.chips} contentContainerStyle={s.menu}>
        {['الكتب الورقية', ...(staff ? ['طلبات الحجز'] : []), 'الإعارات', 'الإشعارات', ...(staff ? ['الإحصائيات'] : [])].map((name) => (
          <TouchableOpacity key={name} style={[s.btn, tab === name && s.active]} onPress={() => { setTab(name); setInput(''); setMessage(''); setForm(null); }}>
            <Text style={s.btnText}>{name === 'الإعارات' ? (staff ? 'إدارة الإعارة والحجز' : 'استعاراتي') : name}
              {name === 'الإشعارات' && unread ? ` (${unread})` : ''}{name === 'طلبات الحجز' && stats['طلبات معلقة'] ? ` (${stats['طلبات معلقة']})` : ''}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
      </>)}
      {staff && isBookTab && !form && button('+ إضافة كتاب ورقي', () => setForm({}))}
      {!!form && (
        <Sheet title={form.id ? 'تعديل الكتاب' : 'إضافة كتاب ورقي'} onClose={() => setForm(null)}>
          {[['title', 'العنوان'], ['author', 'المؤلف'], ['category', 'القسم'], ['location', 'الرف / مكان الكتاب (مثال: رف A-12)']].map(([k, label]) => (
            <TextInput key={k} style={s.input} placeholder={label} value={form[k] || ''} onChangeText={(v) => setForm({ ...form, [k]: v })} />
          ))}
          <View style={s.row}>
            {button(form.image_url ? 'تغيير الصورة ' : 'إضافة صورة', pickImage)}
            {button('حفظ', saveBook)}
            {button('إلغاء', () => setForm(null))}
          {!!form.id && button(confirmDelete ? 'تأكيد الحذف النهائي' : 'حذف الكتاب', () => { if (confirmDelete) { act(`books/${form.id}/paper`, {}, 'DELETE'); setForm(null); } else setConfirmDelete(true); })}
          </View>
        </Sheet>
      )}
      {!!lend && (
        <Sheet title={`إعارة: ${lend.Title}`} onClose={() => setLend(null)}>
          <TextInput style={s.input} placeholder="بريد الطالب" value={input} onChangeText={setInput} />
          <TextInput style={s.input} placeholder="رمز بطاقة الطالب QR" value={qr} onChangeText={setQr} />
          <TextInput style={s.input} placeholder="باركود النسخة (اختياري)" value={barcode} onChangeText={setBarcode} />
          <View style={s.row}>
            {button('مسح البطاقة', () => openScanner('qr'))}
            {button('مسح الباركود', () => openScanner('barcode'))}
            {button('تسليم الكتاب', () => { act('loans/lend', { book_id: lend.id, email: input, qr, barcode }); setLend(null); })}
          </View>
        </Sheet>
      )}
      {!!copyFor && (
        <Sheet title={`نسخة و ISBN: ${copyFor.Title}`} onClose={() => setCopyFor(null)}>
          <TextInput style={s.input} placeholder="رقم ISBN (اكتبه أو امسحه)" value={isbn} onChangeText={setIsbn} />
          <View style={s.row}>
            {button('مسح ISBN بالكاميرا', () => openScanner('isbn'))}
            {button('حفظ ISBN', () => act(`books/${copyFor.id}/isbn`, { isbn }, 'PUT'))}
            {button('+ إضافة نسخة جديدة', () => { act(`books/${copyFor.id}/copies`); setCopyFor(null); })}
          </View>
        </Sheet>
      )}
      {!!info && (
        <Sheet title={info.type === 'student' ? `الطالب: ${info.user.Username}` : info.book.Title} onClose={() => setInfo(null)}>
          {info.type === 'student'
            ? <Text style={s.text}>البريد: {info.user.Email}</Text>
            : <>
                <Text style={s.text}>المؤلف: {info.book.Author} | القسم: {info.book.category || '—'}</Text>
                <Text style={s.text}>الرف: {info.book.Location || 'لم يحدد'} | ISBN: {info.book.ISBN || '—'}</Text>
                <Text style={s.text}>النسخ: {info.copies.map((c: any) => `${c.Barcode} (${c.State})`).join('، ')}</Text>
                {!!info.copies[0] && <View style={{ alignItems: 'center', gap: 4 }}><QRCode value={info.copies[0].Barcode} size={150} /><Text style={s.text}>{info.copies[0].Barcode}</Text></View>}
                {!!info.book.OnHold && <Text style={s.late}>محجوز إدارياً</Text>}
              </>}
          <Text style={s.title}>سجل الاستعارة والحجز</Text>
          {info.loans.map((l: any) => (
            <View key={l.id} style={s.loan}>
              <Text style={s.loanTitle}>{info.type === 'student' ? l.Title : `${l.Username} — ${l.Email}`}</Text>
              <Text style={l.overdue ? s.late : s.text}>{l.overdue ? 'متأخر' : STATUS[l.Status]} | الحجز/الاستعارة: {day(l.BorrowedAt || l.ReadyUntil)} | الاسترداد: {day(l.DueAt)} | الإرجاع: {day(l.ReturnedAt)}</Text>
            </View>
          ))}
          {!info.loans.length && <Text style={s.text}>لا توجد سجلات</Text>}
        </Sheet>
      )}
      {tab === 'الإحصائيات' && (
        <View style={[s.row, s.statsGrid]}>
          {Object.entries(stats).map(([label, n]) => (
            <View key={label} style={s.stat}><Text style={s.tileNum}>{n}</Text><Text style={s.paperText}>{label}</Text></View>
          ))}
        </View>
      )}
      {!!message && <Text style={s.late}>{message}</Text>}
      {isBookTab && <TextInput style={s.input} placeholder="بحث بالعنوان أو المؤلف" value={query} onChangeText={setQuery} />}
      {isBookTab && <FlatList horizontal style={s.chips} data={categories} keyExtractor={(c) => c}
        renderItem={({ item }) => (
          <TouchableOpacity style={[s.btn, category === item && s.active]} onPress={() => setCategory(item)}><Text style={s.btnText}>{item}</Text></TouchableOpacity>
        )} />}
      {staff && ['الإعارات', 'طلبات الحجز'].includes(tab) && <TextInput style={s.input} value={input} onChangeText={setInput}
        placeholder={tab === 'الكتب الورقية' ? 'بريد الطالب للإعارة، أو موقع الكتاب للحفظ' : 'التاريخ الجديد 2027-01-31 أو نص التنبيه'} />}
      {staff && tab === 'الكتب الورقية' && !form && <View style={s.row}>{button('مسح بطاقة طالب أو كتاب', () => openScanner('any'))}</View>}
      {!!scan && (
        <View>
          <CameraView style={{ height: 240 }} barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'code39', 'ean13', 'ean8', 'upc_a'] }} onBarcodeScanned={({ data }) => { const mode = scan; setScan(''); if (mode === 'any') api(`scan?code=${encodeURIComponent(data)}`).then(setInfo).catch((e) => setMessage(e.message)); else if (mode === 'isbn') setIsbn(data); else (mode === 'qr' ? setQr : setBarcode)(data); }} />
          {button('إغلاق الكاميرا', () => setScan(''))}
        </View>
      )}
      {tab === 'الإعارات' && staff && button('تقرير Excel', () => Linking.openURL(`${SERVER_URL}/api/reports/loans.xlsx?token=${user.token}`))}
      {tab === 'الإعارات' && String(user.role).toLowerCase() === 'admin' && button('حفظ المكتوب أعلاه كغرامة يومية', () => act('admin/fine-rate', { value: input }, 'PUT'))}
      {tab === 'الإعارات' && (
        <View style={s.hero}>
          <Text style={s.heroTitle}>{staff ? 'إدارة الإعارة والحجز' : 'استعاراتي'} </Text>
          <Text style={s.paperText}>متابعة الطلبات والتسليم والإرجاع</Text>
        </View>
      )}
      {tab === 'الإعارات' && (
        <View style={s.summary}>
          {[['all', 'الكل'], ['Pending', 'الطلبات'], ['Reserved', 'محجوزة'], ['Borrowed', 'مستعارة'], ['late', 'متأخرة']].map(([k, label]) => (
            <TouchableOpacity key={k} style={[s.tile, filter === k && s.tileOn]} onPress={() => setFilter(k)}>
              <Text style={s.tileNum}>{loans.filter((l) => k === 'all' || (k === 'late' ? l.overdue : l.Status === k)).length}</Text>
              <Text style={s.paperText}>{({ all: '', Pending: '', Reserved: '', Borrowed: '', late: '' } as any)[k]} {label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      {tab === 'الإشعارات' && button('تعليم الكل كمقروء', () => act('me/notifications/read', {}, 'PUT'))}
      {section ? (
        <View style={s.grid}>
          {(data as any[]).map((item) => <View key={item.id} style={paper ? undefined : s.full}>{renderRow(item)}</View>)}
          {!data.length && tab !== 'الإحصائيات' && <Text style={s.text}>لا توجد سجلات</Text>}
        </View>
      ) : (
        <FlatList key={columns} numColumns={columns} data={data as any[]} keyExtractor={(i) => String(i.id)} renderItem={({ item }) => renderRow(item)} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, padding: 12, backgroundColor: '#FFFFFF' },
  header: { fontSize: 20, fontWeight: '700', color: '#382D20', textAlign: 'center', marginBottom: 8 },
  row: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
  chips: { flexGrow: 0, marginVertical: 4 },
  btn: { backgroundColor: '#F7EDD5', borderWidth: 1, borderColor: '#D9BE7E', borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12, marginHorizontal: 2 },
  active: { backgroundColor: '#E9D5A3', borderColor: '#B8934A' },
  btnText: { color: '#7A5C26', textAlign: 'center', fontWeight: '700' },
  input: { borderWidth: 1, borderColor: '#D4B46A', borderRadius: 8, padding: 8, marginVertical: 4, textAlign: 'right' },
  card: { flexDirection: 'row-reverse', backgroundColor: '#FCF9F3', borderWidth: 1, borderColor: '#D4B46A', borderRadius: 10, padding: 10, marginVertical: 5, gap: 10 },
  info: { flex: 1, flexDirection: 'column' },
  cover: { width: 70, height: 100, borderRadius: 6, backgroundColor: '#F6EFE2' },
  title: { fontWeight: '700', color: '#382D20', textAlign: 'right' },
  text: { color: '#6B5D49', textAlign: 'right' },
  paper: { margin: 5, padding: 8, borderRadius: 14, backgroundColor: '#FCF9F3', borderWidth: 1, borderColor: '#EAD9AE', gap: 3 },
  paperCover: { width: '100%', aspectRatio: 5 / 7, borderRadius: 10, backgroundColor: '#F6EFE2' },
  paperTitle: { fontWeight: '700', color: '#382D20', textAlign: 'center', minHeight: 38 },
  paperText: { color: '#6B5D49', textAlign: 'center', fontSize: 12 },
  badge: { position: 'absolute', top: 6, left: 6, backgroundColor: '#2F6B45', color: '#FFFFFF', borderRadius: 8, paddingHorizontal: 8, fontSize: 12 },
  badgeOut: { backgroundColor: '#A8321F' },
  stars: { flexDirection: 'row', justifyContent: 'center' },
  star: { fontSize: 20, color: '#C99A2E', paddingHorizontal: 2 },
  badgeHold: { backgroundColor: '#8A6420' },
  summary: { flexDirection: 'row-reverse', gap: 6, marginVertical: 6 },
  tile: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 14, backgroundColor: '#FFFBF2', borderWidth: 1, borderColor: '#F0E2BD' },
  tileOn: { borderColor: '#C9A44C', borderWidth: 2, backgroundColor: '#F8EDCF' },
  tileNum: { fontSize: 20, fontWeight: '800', color: '#9C7638' },
  loan: { backgroundColor: '#FFFCF5', borderRadius: 18, padding: 16, marginVertical: 7, borderWidth: 1, borderColor: '#F0E2BD', borderRightWidth: 5, borderRightColor: '#DCC07C', gap: 8, shadowColor: '#B8934A', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  loanHead: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  loanTitle: { flex: 1, fontSize: 16, fontWeight: '800', color: '#382D20', textAlign: 'right' },
  pill: { color: '#FFFFFF', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, fontSize: 12 },
  dates: { flexDirection: 'row-reverse', justifyContent: 'space-around', backgroundColor: '#FBF4E2', borderRadius: 12, padding: 8 },
  date: { fontWeight: '700', color: '#382D20', textAlign: 'center' },
  embedded: { width: '100%', marginBottom: 14 },
  grid: { flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'flex-start' },
  full: { width: '100%' },
  hero: { alignItems: 'center', paddingVertical: 14, borderRadius: 18, backgroundColor: '#FAF0D7', borderWidth: 1, borderColor: '#E3CC93', marginBottom: 6 },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#8A6A2F' },
  place: { backgroundColor: '#FBF4E2', borderRadius: 8, padding: 5 },
  placeText: { color: '#7A5C26', fontSize: 12, textAlign: 'center' },
  menu: { flexDirection: 'row-reverse', gap: 4, flexGrow: 1, justifyContent: 'center', paddingBottom: 4 },
  statsGrid: { justifyContent: 'center' },
  stat: { flexGrow: 1, flexBasis: 130, minHeight: 100, borderRadius: 14, borderWidth: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFF9EA', borderColor: '#E3CC93' },
  backdrop: { flex: 1, backgroundColor: 'rgba(56,45,32,0.35)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '88%', backgroundColor: '#FFFCF5', borderRadius: 20, borderWidth: 1, borderColor: '#E3CC93', padding: 16, gap: 10 },
  sheetHead: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderColor: '#F0E2BD', paddingBottom: 8 },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: '#8A6A2F', flexShrink: 1, textAlign: 'right' },
  closeBtn: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: '#E3CC93', alignItems: 'center', justifyContent: 'center' },
  late: { color: '#A8321F', fontWeight: '700', textAlign: 'right' },
});