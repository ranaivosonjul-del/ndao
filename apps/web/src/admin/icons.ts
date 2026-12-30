import {
  Ban,
  CalendarCheck,
  CalendarClock,
  CalendarRange,
  CarFront,
  CircleCheck,
  Hotel,
  IdCard,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Package,
  Route,
  Send,
  Settings,
  ShieldCheck,
  Star,
  Wallet,
  Waypoints,
  Wrench,
} from '@lucide/vue';
import type { Component } from 'vue';

export type Tone = 'ok' | 'warn' | 'info' | 'danger' | 'muted';

export const sectionIcons: Record<string, Component> = {
  dashboard: LayoutDashboard,
  reservations: CalendarCheck,
  vehicles: CarFront,
  drivers: IdCard,
  accommodations: Hotel,
  circuits: Route,
  options: Package,
  cities: MapPin,
  'road-segments': Waypoints,
  admins: ShieldCheck,
  calendar: CalendarRange,
  reviews: Star,
  settings: Settings,
};

export const PAYMENT_METHODS = ['MVOLA', 'ORANGE_MONEY', 'AIRTEL_MONEY', 'VIREMENT', 'ESPECES', 'AUTRE'];

export const STATUSES = ['EN_ATTENTE_WHATSAPP', 'DEVIS_ENVOYE', 'ACOMPTE_RECU', 'CONFIRMEE', 'ANNULEE'];

export const statusMeta: Record<string, { icon: Component; tone: Tone }> = {
  EN_ATTENTE_WHATSAPP: { icon: MessageCircle, tone: 'warn' },
  DEVIS_ENVOYE: { icon: Send, tone: 'info' },
  ACOMPTE_RECU: { icon: Wallet, tone: 'info' },
  CONFIRMEE: { icon: CircleCheck, tone: 'ok' },
  ANNULEE: { icon: Ban, tone: 'danger' },
};

export const resourceStatusMeta: Record<string, { icon: Component; tone: Tone }> = {
  DISPONIBLE: { icon: CircleCheck, tone: 'ok' },
  RESERVE: { icon: CalendarClock, tone: 'warn' },
  MAINTENANCE: { icon: Wrench, tone: 'danger' },
};

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join('') || '?';
