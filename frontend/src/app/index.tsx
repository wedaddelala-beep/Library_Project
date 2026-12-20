import { SERVER_URL as SHARED_SERVER_URL } from '../lib/server';
import React, { useState } from 'react';
import { StyleSheet, View, TouchableOpacity, TextInput, SafeAreaView, useWindowDimensions, Platform, ActivityIndicator, Image, Alert, ScrollView, Modal } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from '../lib/gold-ui';

// عنوان الخادم موحّد للمتصفح والهاتف وExpo Go
const API_BASE_URL = SHARED_SERVER_URL;

// أيقونة عين مرسومة بالكود (بدون أي مكتبة خارجية)
const EyeIcon = ({ slashed, color = '#8C6D46', size = 26 }: { slashed: boolean; color?: string; size?: number }) => (
  <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: size, height: size * 0.62, borderRadius: size, borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: size * 0.36, height: size * 0.36, borderRadius: size, backgroundColor: color }} />
    </View>
    {slashed ? <View style={{ position: 'absolute', width: size * 1.2, height: 2.5, backgroundColor: color, transform: [{ rotate: '-45deg' }] }} /> : null}
  </View>
);

export default function App() {
  const { width } = useWindowDimensions();
  const router = useRouter();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [lang, setLang] = useState<'ar' | 'en'>('ar');

  // حقول المدخلات
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [name, setName] = useState('');

  // حالات نسيان كلمة المرور واستعادة الكود
  const [forgotModalVisible, setForgotModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetStep, setResetStep] = useState<1 | 2>(1); // 1: إدخال الإيميل، 2: إدخال الكود الجديد
  const [verificationCode, setVerificationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // حالات التحميل والأخطاء والنجاح
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // نصوص الواجهة باللغتين
  const t = {
    loginTab: lang === 'ar' ? 'تسجيل الدخول' : 'Sign In',
    registerTab: lang === 'ar' ? 'إنشاء حساب طالب جديد' : 'New Student Registration',
    userLabel: lang === 'ar' ? 'البريد الإلكتروني' : 'Email Address',
    userPlaceholder: lang === 'ar' ? 'أدخل بريدك الإلكتروني' : 'Enter your email',
    passLabel: lang === 'ar' ? 'كلمة المرور' : 'Password',
    passPlaceholder: '••••••••',
    nameLabel: lang === 'ar' ? 'اسم الطالب الكامل' : 'Full Name',
    namePlaceholder: lang === 'ar' ? 'أدخل اسمك الثلاثي' : 'Enter your full name',
    loginBtn: lang === 'ar' ? 'دخول للنظام' : 'Login',
    registerBtn: lang === 'ar' ? 'تسجيل الحساب' : 'Register Account',
    guestBtn: lang === 'ar' ? 'الدخول كضيف' : 'Enter as Guest',
    switchToRegister: lang === 'ar' ? 'ليس لديك حساب؟ سجل الآن كطالب' : "Don't have an account? Register as Student",
    switchToLogin: lang === 'ar' ? 'لديك حساب بالفعل؟ تسجيل الدخول' : 'Already have an account? Sign In',
    forgotPass: lang === 'ar' ? 'هل نسيت كلمة المرور؟' : 'Forgot Password?',
    libraryTitle: lang === 'ar' ? 'نظام المكتبة الأكاديمية' : 'Academic Library System',
    librarySubTitle: lang === 'ar' ? 'منظومة لإدارة مكتبة كلية العلوم - جامعة الزنتان' : 'Library Management System - Univ. of Zintan',
  };

  // دالة تسجيل الدخول
  const handleLogin = async () => {
    setErrorMessage('');
    setSuccessMessage('');
    
    if (!email.trim() || !password.trim()) {
      setErrorMessage(lang === 'ar' ? 'الرجاء إدخال البريد وكلمة المرور' : 'Please enter email and password');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password: password }),
      });

      const data = await response.json();

      if (response.ok) {
        await AsyncStorage.setItem('userData', JSON.stringify(data.user));
        const userRole = data.user.role ? data.user.role.toLowerCase() : '';

        if (userRole === 'admin') {
          router.replace('/admin');
        } else if (userRole === 'librarian') {
          router.replace('/Staff');   // واجهة الموظفين (بيج وذهبي)
        } else {
          router.replace('/home');
        }
      } else {
        setErrorMessage(data.error || (lang === 'ar' ? 'بيانات الدخول غير صحيحة' : 'Invalid login credentials'));
      }
    } catch (error) {
      setErrorMessage(lang === 'ar' ? 'تعذر الاتصال بالخادم، تأكد من تشغيل خادم بايثون' : 'Server connection failed');
    } finally {
      setLoading(false);
    }
  };

  // دالة تسجيل حساب طالب جديد وتوجيهه تلقائياً
  const handleRegister = async () => {
    setErrorMessage('');
    setSuccessMessage('');

    if (!name.trim() || !email.trim() || !password.trim()) {
      setErrorMessage(lang === 'ar' ? 'الرجاء تعبئة جميع الحقول المطلوبة' : 'Please fill in all fields');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          password: password,
          role: 'Student'
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccessMessage(lang === 'ar' ? 'تم إنشاء الحساب بنجاح! جاري تسجيل الدخول...' : 'Account created successfully! Signing in...');
        
        const loginResponse = await fetch(`${API_BASE_URL}/api/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password: password }),
        });
        const loginData = await loginResponse.json();

        if (loginResponse.ok) {
          await AsyncStorage.setItem('userData', JSON.stringify(loginData.user));
          setTimeout(() => {
            router.replace('/home');
          }, 1000);
        } else {
          setMode('login');
          setSuccessMessage(lang === 'ar' ? 'تم التسجيل بنجاح، يرجى تسجيل الدخول' : 'Registered successfully, please sign in');
        }
      } else {
        setErrorMessage(data.error || (lang === 'ar' ? 'فشل إنشاء الحساب' : 'Registration failed'));
      }
    } catch (error) {
      setErrorMessage(lang === 'ar' ? 'تعذر الاتصال بالخادم، تأكد من تشغيل خادم بايثون' : 'Server connection failed');
    } finally {
      setLoading(false);
    }
  };

  // التوجيه كضيف لصفحة عن الكلية والمكتبة (about.tsx)
  const handleGuestAccess = () => {
    router.push('/about');
  };

  // إرسال كود الاستعادة إلى البريد عبر الخادم (الكود يُولَّد في الخادم ولا يُعرض في التطبيق)
  const handleSendResetCode = async () => {
    const email = resetEmail.trim().toLowerCase();
    if (!email) {
      Alert.alert('تنبيه', 'يرجى إدخال البريد الإلكتروني المسجل');
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/password/request-code`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { Alert.alert('خطأ', data.error || 'تعذر إرسال الكود، حاول لاحقاً'); return; }
      Alert.alert('تم ', data.message || 'إن كان البريد مسجلاً فقد أُرسل إليه كود التحقق.');
      setResetStep(2);
    } catch (e) {
      Alert.alert('خطأ', 'تعذر الاتصال بالخادم');
    }
  };

  // تأكيد الكود وتغيير كلمة المرور عبر الخادم
  const handleVerifyAndReset = async () => {
    if (!verificationCode.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال كود التحقق المرسل إلى بريدك');
      return;
    }
    if (newPassword.length < 8) {
      Alert.alert('تنبيه', 'كلمة المرور الجديدة يجب ألا تقل عن 8 أحرف');
      return;
    }
    try {
      const res = await fetch(`${API_BASE_URL}/api/password/reset`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail.trim().toLowerCase(), code: verificationCode.trim(), new_password: newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { Alert.alert('خطأ', data.error || 'كود التحقق غير صحيح أو منتهي'); return; }
      Alert.alert('نجاح ', data.message || 'تم تحديث كلمة المرور، يمكنك تسجيل الدخول الآن.');
      setForgotModalVisible(false);
      setResetStep(1);
      setResetEmail('');
      setVerificationCode('');
      setNewPassword('');
    } catch (e) {
      Alert.alert('خطأ', 'تعذر الاتصال بالخادم');
    }
  };

  return (
    <SafeAreaView style={styles.container}>

      {/* الخلفية الجمالية المتوهجة */}
      <View style={styles.bgGlowTop} />
      <View style={styles.bgGlowBottom} />

      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>

        {/* زر تبديل اللغة في الأعلى */}
        <View style={styles.topBar}>
          <TouchableOpacity 
            style={styles.langToggleBtn} 
            onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')}
          >
            <Text style={styles.langToggleText}>{lang === 'ar' ? 'English' : 'عربي'}</Text>
          </TouchableOpacity>
        </View>

        {/* النموذج المتوسط بالكامل مع دمج الشعار */}
        <View style={styles.glassFormCard}>

          {/* شعار الكلية والمكتبة المدمج بروعة */}
          <View style={styles.logoContainer}>
            <Image 
              source={require('../../assets/images/مكتبة .png')} 
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={styles.libraryTitle}>{t.libraryTitle}</Text>
            <Text style={styles.librarySubTitle}>{t.librarySubTitle}</Text>
          </View>

          <View style={styles.titleHeader}>
            <Text style={styles.titleHeaderText}>{mode === 'login' ? t.loginTab : t.registerTab}</Text>
          </View>

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
          {successMessage ? <Text style={styles.successText}>{successMessage}</Text> : null}

          {mode === 'register' && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>{t.nameLabel}</Text>
              <TextInput 
                style={styles.glassInput} 
                value={name}
                onChangeText={setName}
                placeholder={t.namePlaceholder}
                placeholderTextColor="#A09382"
              />
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>{t.userLabel}</Text>
            <TextInput 
              style={styles.glassInput} 
              value={email}
              onChangeText={setEmail}
              placeholder={t.userPlaceholder}
              placeholderTextColor="#A09382"
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>{t.passLabel}</Text>
            <View style={styles.passwordWrap}>
              <TextInput
                style={[styles.glassInput, { paddingLeft: 46 }]}
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={setPassword}
                placeholder={t.passPlaceholder}
                placeholderTextColor="#A09382"
                autoCapitalize="none"
              />
              <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPassword(!showPassword)}>
                <EyeIcon slashed={showPassword} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.actionColumn}>
            <TouchableOpacity 
              style={styles.glassLoginBtn} 
              onPress={mode === 'login' ? handleLogin : handleRegister} 
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#FFFDF9" size="small" />
              ) : (
                <Text style={styles.loginBtnText}>
                  {mode === 'login' ? t.loginBtn : t.registerBtn}
                </Text>
              )}
            </TouchableOpacity>

            {/* زر الدخول كضيف بدون رموز */}
            <TouchableOpacity style={styles.guestBtn} onPress={handleGuestAccess}>
              <Text style={styles.guestBtnText}>{t.guestBtn}</Text>
            </TouchableOpacity>
            
            <View style={styles.linksRow}>
              {mode === 'login' ? (
                <>
                  <TouchableOpacity style={styles.forgotLink} onPress={() => setForgotModalVisible(true)}>
                    <Text style={styles.forgotText}>{t.forgotPass}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                    style={styles.switchModeLink}
                    onPress={() => { setMode('register'); setErrorMessage(''); setSuccessMessage(''); }}
                  >
                    <Text style={styles.switchModeText}>{t.switchToRegister}</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity 
                  style={styles.switchModeLink}
                  onPress={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}
                >
                  <Text style={styles.switchModeText}>{t.switchToLogin}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

        </View>

      </ScrollView>

      {/* نافذة منبثقة لاستعادة كلمة المرور عبر الإيميل أو الهاتف */}
      <Modal visible={forgotModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <TouchableOpacity style={{ alignSelf: 'flex-end' }} onPress={() => setForgotModalVisible(false)}>
              <Text style={{ fontWeight: 'bold', color: '#6E5230' }}>إغلاق </Text>
            </TouchableOpacity>

            <Text style={styles.modalTitle}>استعادة كلمة المرور</Text>

            {resetStep === 1 ? (
              <>
                <Text style={styles.modalSubText}>أدخل بريدك الإلكتروني المسجل لإرسال كود التحقق:</Text>
                <TextInput 
                  style={styles.glassInput} 
                  placeholder="البريد الإلكتروني" 
                  value={resetEmail} 
                  onChangeText={setResetEmail}
                  autoCapitalize="none"
                />
                <TouchableOpacity style={styles.modalActionBtn} onPress={handleSendResetCode}>
                  <Text style={styles.modalBtnText}>إرسال كود التحقق </Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.modalSubText}>أدخل كود التحقق المرسل إلى بريدك وكلمة المرور الجديدة (8 أحرف على الأقل):</Text>
                <TextInput 
                  style={styles.glassInput} 
                  placeholder="كود التحقق (6 أرقام)" 
                  value={verificationCode} 
                  onChangeText={setVerificationCode}
                  keyboardType="numeric"
                />
                <View style={[styles.passwordWrap, { marginTop: 8 }]}>
                  <TextInput
                    style={[styles.glassInput, { paddingLeft: 46 }]}
                    placeholder="كلمة المرور الجديدة"
                    secureTextEntry={!showNewPass}
                    value={newPassword}
                    onChangeText={setNewPassword}
                    autoCapitalize="none"
                  />
                  <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowNewPass(!showNewPass)}>
                    <EyeIcon slashed={showNewPass} />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity style={styles.modalActionBtn} onPress={handleVerifyAndReset}>
                  <Text style={styles.modalBtnText}>تحديث كلمة المرور </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const fontFamilyStyle = Platform.select({
  ios: 'Arial',
  android: 'sans-serif',
  default: 'Almarai, Tajawal, Cairo, "Segoe UI", Tahoma, Arial, sans-serif',
});

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: '#FFFFFF',
    position: 'relative',
    overflow: 'hidden',
  },
  bgGlowTop: {
    position: 'absolute',
    top: -100,
    right: -100,
    width: 350,
    height: 350,
    borderRadius: 175,
    backgroundColor: 'rgba(212, 175, 55, 0.12)',
  },
  bgGlowBottom: {
    position: 'absolute',
    bottom: -120,
    left: -120,
    width: 400,
    height: 400,
    borderRadius: 200,
    backgroundColor: 'rgba(184, 144, 71, 0.1)',
  },
  scrollContainer: { 
    flexGrow: 1, 
    justifyContent: 'center', 
    alignItems: 'center', 
    padding: 20,
    zIndex: 2,
  },
  topBar: {
    position: 'absolute',
    top: 20,
    right: 25,
    zIndex: 10,
  },
  langToggleBtn: {
    backgroundColor: 'rgba(212, 175, 55, 0.15)',
    borderWidth: 1,
    borderColor: '#D6B76D',
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  langToggleText: {
    color: '#725232',
    fontWeight: '800',
    fontSize: 14,
    fontFamily: fontFamilyStyle,
  },
  glassFormCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: 'rgba(255, 255, 255, 0.85)',
    borderRadius: 26,
    padding: 30,
    borderWidth: 1.5,
    borderColor: 'rgba(212, 175, 55, 0.4)',
    shadowColor: '#8A7658',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    elevation: 5,
    alignItems: 'center',
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  logoImage: {
    width: 90,
    height: 90,
    borderRadius: 45,
    borderWidth: 1.5,
    borderColor: '#B89047',
    marginBottom: 10,
  },
  libraryTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#6E5230',
    fontFamily: fontFamilyStyle,
    textAlign: 'center',
  },
  librarySubTitle: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#8C6D46',
    marginTop: 4,
    fontFamily: fontFamilyStyle,
    textAlign: 'center',
  },
  titleHeader: {
    width: '100%',
    backgroundColor: '#F1E5CC',
    borderWidth: 1,
    borderColor: '#D6B76D',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 20,
  },
  titleHeaderText: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#6B4E1E',
    fontFamily: fontFamilyStyle,
  },
  errorText: {
    color: '#8A5A22',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
    fontFamily: fontFamilyStyle,
    textAlign: 'center',
  },
  successText: {
    color: '#A98236',
    fontSize: 14,
    fontWeight: 'bold',
    marginBottom: 10,
    fontFamily: fontFamilyStyle,
    textAlign: 'center',
  },
  inputGroup: {
    width: '100%',
    marginBottom: 14,
  },
  label: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#8C6D46',
    marginBottom: 6,
    fontFamily: fontFamilyStyle,
    textAlign: 'right',
  },
  glassInput: {
    width: '100%',
    backgroundColor: '#FCF9F3',
    borderWidth: 1.2,
    borderColor: 'rgba(212, 175, 55, 0.5)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
    color: '#382D20',
    fontFamily: fontFamilyStyle,
    textAlign: 'right',
  },
  actionColumn: {
    width: '100%',
    marginTop: 8,
    gap: 10,
  },
  glassLoginBtn: {
    backgroundColor: '#F1E5CC',
    borderWidth: 1,
    borderColor: '#D6B76D',
    paddingVertical: 13,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  loginBtnText: {
    color: '#6B4E1E',
    fontWeight: 'bold',
    fontSize: 17,
    fontFamily: fontFamilyStyle,
  },
  guestBtn: {
    backgroundColor: 'rgba(184, 144, 71, 0.15)',
    borderWidth: 1,
    borderColor: '#B89047',
    paddingVertical: 11,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  guestBtnText: {
    color: '#6E5230',
    fontWeight: 'bold',
    fontSize: 15,
    fontFamily: fontFamilyStyle,
  },
  linksRow: {
    width: '100%',
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  forgotLink: {
    paddingVertical: 4,
  },
  forgotText: {
    color: '#8C6D46',
    fontSize: 14,
    fontWeight: 'bold',
    textDecorationLine: 'underline',
    fontFamily: fontFamilyStyle,
  },
  switchModeLink: {
    paddingVertical: 4,
  },
  switchModeText: {
    color: '#6E5230',
    fontSize: 14,
    fontWeight: 'bold',
    textDecorationLine: 'underline',
    fontFamily: fontFamilyStyle,
  },
  passwordWrap: { width: '100%', position: 'relative', justifyContent: 'center' },
  eyeBtn: { position: 'absolute', left: 6, paddingHorizontal: 10, paddingVertical: 8 },
  eyeTxt: { fontSize: 20 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FCF9F3',
    borderRadius: 20,
    padding: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#6E5230',
    textAlign: 'center',
    marginBottom: 10,
  },
  modalSubText: {
    fontSize: 15,
    color: '#8C6D46',
    textAlign: 'right',
    marginBottom: 12,
  },
  modalActionBtn: {
    backgroundColor: '#F1E5CC',
    borderWidth: 1,
    borderColor: '#D6B76D',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 15,
  },
  modalBtnText: {
    color: '#6B4E1E',
    fontWeight: 'bold',
    fontSize: 16,
  },
});