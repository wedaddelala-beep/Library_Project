import type { ReactElement } from 'react';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';

type Props = { name: string; size?: number; color?: string };

const L = (x1: number, y1: number, x2: number, y2: number) => <Line x1={x1} y1={y1} x2={x2} y2={y2} />;

const SHAPES: Record<string, ReactElement> = {
  'grid-outline': <><Rect x="3" y="3" width="7" height="7" rx="1.5" /><Rect x="14" y="3" width="7" height="7" rx="1.5" /><Rect x="14" y="14" width="7" height="7" rx="1.5" /><Rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
  'home-outline': <><Path d="M3 11l9-8 9 8" /><Path d="M5 10v10h14V10" /><Path d="M10 20v-6h4v6" /></>,
  'book-outline': <><Path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3z" /><Path d="M21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z" /></>,
  'bookmark-outline': <Path d="M6 3h12v18l-6-4-6 4z" />,
  'alert-circle-outline': <><Circle cx="12" cy="12" r="9" />{L(12, 7.5, 12, 13)}{L(12, 16.2, 12, 16.4)}</>,
  'qr-code-outline': <><Rect x="3" y="3" width="6" height="6" rx="1" /><Rect x="15" y="3" width="6" height="6" rx="1" /><Rect x="3" y="15" width="6" height="6" rx="1" />{L(15, 15, 15, 21)}{L(18, 15, 18, 17)}{L(21, 15, 21, 21)}{L(18, 20, 18, 21)}</>,
  'calendar-outline': <><Rect x="3" y="5" width="18" height="16" rx="2" />{L(3, 10, 21, 10)}{L(8, 3, 8, 7)}{L(16, 3, 16, 7)}</>,
  'people-outline': <><Circle cx="9" cy="8" r="3.5" /><Path d="M2 20c0-4 3-6 7-6s7 2 7 6" /><Circle cx="17" cy="9" r="2.5" /><Path d="M17 14c3 0 5 1.5 5 5" /></>,
  'person-outline': <><Circle cx="12" cy="8" r="4" /><Path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7" /></>,
  'bar-chart-outline': <>{L(5, 21, 5, 12)}{L(12, 21, 12, 4)}{L(19, 21, 19, 15)}</>,
  'notifications-outline': <><Path d="M6 17v-6a6 6 0 0 1 12 0v6l2 2H4z" /><Path d="M10 21a2 2 0 0 0 4 0" /></>,
  'albums-outline': <><Rect x="4" y="7" width="16" height="13" rx="2" />{L(7, 3.5, 17, 3.5)}</>,
  'document-text-outline': <><Path d="M6 3h8l4 4v14H6z" />{L(9, 12, 15, 12)}{L(9, 16, 15, 16)}</>,
  'settings-outline': <><Circle cx="12" cy="12" r="3" /><Circle cx="12" cy="12" r="8" strokeDasharray="3 2.2" /></>,
  'log-out-outline': <><Path d="M9 4H5v16h4" /><Path d="M16 8l4 4-4 4" />{L(20, 12, 9, 12)}</>,
  'ellipse-outline': <Circle cx="12" cy="12" r="8" />,
  'library-outline': <><Rect x="3" y="4" width="4" height="16" rx="1" /><Rect x="9" y="4" width="4" height="16" rx="1" /><Path d="M15.5 6.5l4-1 3 14-4 1z" /></>,
  'search-outline': <><Circle cx="11" cy="11" r="6.5" />{L(16, 16, 21, 21)}</>,
  'chevron-up': <Path d="M6 15l6-6 6 6" />,
  'chevron-down': <Path d="M6 9l6 6 6-6" />,
  close: <>{L(6, 6, 18, 18)}{L(18, 6, 6, 18)}</>,
  'swap-horizontal-outline': <><Path d="M4 8h15l-3-3" /><Path d="M20 16H5l3 3" /></>,
  'time-outline': <><Circle cx="12" cy="12" r="9" /><Path d="M12 7v5l3 2" /></>,
  'school-outline': <><Path d="M2 9l10-5 10 5-10 5z" /><Path d="M6 11.5V16c3 2.5 9 2.5 12 0v-4.5" /></>,
  'star-outline': <Polygon points="12,3 14.6,9 21,9.5 16,13.8 17.6,20 12,16.6 6.4,20 8,13.8 3,9.5 9.4,9" />,
  star: <Polygon points="12,3 14.6,9 21,9.5 16,13.8 17.6,20 12,16.6 6.4,20 8,13.8 3,9.5 9.4,9" fill="currentColor" />,
  'heart-outline': <Path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z" />,
  'checkmark-outline': <Path d="M5 12.5l4.5 4.5L19 7.5" />,
  'create-outline': <><Path d="M4 20h4L19 9l-4-4L4 16z" />{L(13, 7, 17, 11)}</>,
};

export function Ionicons({ name, size = 22, color = '#6B7280' }: Props) {
  const shape = SHAPES[name] || SHAPES['ellipse-outline'];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" color={color}>
      {shape}
    </Svg>
  );
}

export const GoldIcon = Ionicons;
export const GOLD_ICONS = SHAPES;