import React from 'react';
import {
  Home,
  Compass,
  Calendar,
  Heart,
  User,
  Bell,
  Search,
  MapPin,
  Phone,
  Mail,
  ShieldCheck,
  Clock,
  Star,
  ArrowLeft,
  ArrowRight,
  Check,
  X,
  Scale,
  Briefcase,
  Laptop,
  GraduationCap,
  Flame,
  Sparkles,
  Video,
  Building2,
  Plus,
  Repeat,
  Users,
  Tag,
  MessageSquare,
  Info,
  LogOut,
  ChevronRight,
  Trash2,
} from 'lucide-react-native';
import { COLORS, ICON_SPEC } from '../theme';

export type AppIconName =
  | 'home'
  | 'explore'
  | 'bookings'
  | 'saved'
  | 'profile'
  | 'bell'
  | 'search'
  | 'pin'
  | 'phone'
  | 'mail'
  | 'shield'
  | 'clock'
  | 'star'
  | 'back'
  | 'forward'
  | 'check'
  | 'close'
  | 'scale'
  | 'briefcase'
  | 'laptop'
  | 'graduation'
  | 'flame'
  | 'sparkles'
  | 'video'
  | 'building'
  | 'plus'
  | 'repeat'
  | 'users'
  | 'tag'
  | 'message'
  | 'info'
  | 'logout'
  | 'chevron-right'
  | 'trash';

const ICON_MAP = {
  home: Home,
  explore: Compass,
  bookings: Calendar,
  saved: Heart,
  profile: User,
  bell: Bell,
  search: Search,
  pin: MapPin,
  phone: Phone,
  mail: Mail,
  shield: ShieldCheck,
  clock: Clock,
  star: Star,
  back: ArrowLeft,
  forward: ArrowRight,
  check: Check,
  close: X,
  scale: Scale,
  briefcase: Briefcase,
  laptop: Laptop,
  graduation: GraduationCap,
  flame: Flame,
  sparkles: Sparkles,
  video: Video,
  building: Building2,
  plus: Plus,
  repeat: Repeat,
  users: Users,
  tag: Tag,
  message: MessageSquare,
  info: Info,
  logout: LogOut,
  'chevron-right': ChevronRight,
  trash: Trash2,
} as const;

interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  fill?: string;
  strokeWidth?: number;
}

/**
 * Consistent 24x24 grid, 2px stroke outline icon wrapper (Lucide).
 */
export function AppIcon({
  name,
  size = ICON_SPEC.nav,
  color = COLORS.black,
  fill = 'none',
  strokeWidth = ICON_SPEC.strokeWidth,
}: AppIconProps) {
  const IconComponent = ICON_MAP[name];
  return (
    <IconComponent
      size={size}
      color={color}
      fill={fill}
      strokeWidth={strokeWidth}
    />
  );
}
