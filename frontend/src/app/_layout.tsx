import { Stack } from 'expo-router';
import { useEffect } from 'react';
import { Cairo_400Regular, useFonts } from '@expo-google-fonts/cairo';
import { Platform } from 'react-native';

// Arabic web font (Almarai) and viewport setup for browser, tablet and phone layouts.
const FONT_STACK = 'Cairo, "IBM Plex Sans Arabic", Tajawal, Almarai, "Segoe UI", Tahoma, Arial, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

function injectWebStyles() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (!document.querySelector('meta[name="viewport"]')) {
    const viewport = document.createElement('meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, initial-scale=1, viewport-fit=cover';
    document.head.appendChild(viewport);
  }
  if (!document.getElementById('app-font')) {
    const link = document.createElement('link');
    link.id = 'app-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Almarai:wght@300;400;700;800&family=Tajawal:wght@400;500;700;800&family=Cairo:wght@400;600;700;900&display=swap';
    document.head.appendChild(link);
  }
  if (!document.getElementById('app-responsive-styles')) {
    const style = document.createElement('style');
    style.id = 'app-responsive-styles';
    style.textContent = `:root { color-scheme: light; --lib-bg: #FFFFFF; --lib-card: #FCF9F3; --lib-beige: #F6EFE2; --lib-gold: #9C7638; --lib-gold-light: #D6B76D; --lib-border: #D4B46A; --lib-ink: #382D20; --lib-muted: #6B5D49; } html, body { min-height: 100%; width: 100%; margin: 0; } #root { width: 100%; margin: 0; } body { background: var(--lib-bg); color: var(--lib-ink); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; letter-spacing: 0.1px; } /* تكبير مقروء موحّد للخط والأيقونات على الويب */ #root { --z: 1.2; zoom: var(--z); height: calc(100vh / var(--z)); min-height: 0; } @media (min-width: 1200px) { #root { --z: 1.25; } } #root div, #root span { font-weight: 400; font-size: 16px; } #root input, #root textarea { font-size: 16px; } #root, #root div, #root span, #root input, #root textarea, #root button { font-family: ${FONT_STACK} !important; } *, *::before, *::after { box-sizing: border-box; } img { max-width: 100%; image-rendering: auto; } html { overflow-x: hidden; scrollbar-color: #D9C7A3 #F6EFE2; } ::selection { background: #EFE0C2; color: #382D20; } #root input, #root textarea { outline-color: #9C7638; } #root [role=button] { transition: box-shadow .18s ease, filter .18s ease, transform .18s ease; } #root [role=button]:focus-visible, #root button:focus-visible { outline: 2px solid #9C7638; outline-offset: 3px; } @media (hover:hover) { #root [role=button]:hover { filter: brightness(1.025); } } @media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; animation-duration: .01ms !important; transition-duration: .01ms !important; } } /* أشرطة تمرير ذهبية ظاهرة */ * { scrollbar-width: thin; scrollbar-color: #D6B76D #F6EFE2; } *::-webkit-scrollbar { width: 12px; height: 12px; } *::-webkit-scrollbar-track { background: #F6EFE2; border-radius: 8px; } *::-webkit-scrollbar-thumb { background: #D6B76D; border-radius: 8px; border: 2px solid #F6EFE2; } *::-webkit-scrollbar-thumb:hover { background: #9C7638; }`
    document.head.appendChild(style);
  }
  document.querySelectorAll('html, body, #root, input, textarea, button').forEach((node) => {
    (node as HTMLElement).style.fontFamily = FONT_STACK;
  });
}

export default function Layout() {
  useFonts({ Cairo_400Regular });
  useEffect(() => { injectWebStyles(); }, []);
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#FFFFFF' } }} />;
}