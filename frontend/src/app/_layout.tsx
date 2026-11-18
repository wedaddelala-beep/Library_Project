import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

// هذا الملف مهم: يحدّد شكل التنقل بين كل الصفحات (بدون شريط عنوان) ويحمّل الخط العربي مرة واحدة.
// خط راقٍ للمكتبة: IBM Plex Sans Arabic (واضح وأنيق وأكاديمي) مع Cairo احتياطاً
const FONT_STACK = '"IBM Plex Sans Arabic", Cairo, Tajawal, "Segoe UI", Tahoma, Arial, sans-serif';

function injectWebFont() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('app-font')) return;
  const link = document.createElement('link');
  link.id = 'app-font';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Cairo:wght@400;600;700;900&display=swap';
  document.head.appendChild(link);
  const style = document.createElement('style');
  style.innerHTML = `html, body, #root, div, span, input, textarea, button { font-family: ${FONT_STACK} !important; } body { background: #FBF7EE; -webkit-font-smoothing: antialiased; letter-spacing: 0.1px; }`;
  document.head.appendChild(style);
}

export default function Layout() {
  useEffect(() => { injectWebFont(); }, []);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FBF7EE' } }} />;
}