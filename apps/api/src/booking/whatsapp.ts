import { Reservation } from '../database/entities';

const formatDate = (d: string) => d.split('-').reverse().join('/');
const formatNumber = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

const TEXTS = {
  fr: {
    hello: 'Bonjour Ndao Voyage ! Je souhaite réserver :',
    ref: 'Référence',
    name: 'Nom',
    trip: 'Circuit / destination',
    dates: 'Dates',
    travelers: 'Voyageurs',
    vehicle: 'Véhicule',
    lodging: 'Hébergement',
    options: 'Options',
    price: 'Prix estimé',
    message: 'Message',
    none: 'aucun',
    noneF: 'aucune',
    thanks: 'Merci de me confirmer la disponibilité.',
  },
  en: {
    hello: 'Hello Ndao Voyage! I would like to book:',
    ref: 'Reference',
    name: 'Name',
    trip: 'Tour / destination',
    dates: 'Dates',
    travelers: 'Travellers',
    vehicle: 'Vehicle',
    lodging: 'Accommodation',
    options: 'Options',
    price: 'Estimated price',
    message: 'Message',
    none: 'none',
    noneF: 'none',
    thanks: 'Please confirm availability. Thank you!',
  },
};

export function reservationMessage(r: Reservation) {
  const lang = r.locale === 'en' ? 'en' : 'fr';
  const t = TEXTS[lang];
  const options = r.priceLines
    .filter((l) => l.kind === 'OPTION')
    .map((l) => (lang === 'en' ? l.labelEn : l.labelFr));
  const stays = r.stays.map((s) => `${s.name} (${formatDate(s.checkIn)} → ${formatDate(s.checkOut)})`);
  return [
    t.hello,
    '',
    `${t.ref} : ${r.reference}`,
    `${t.name} : ${r.customerName}`,
    `${t.trip} : ${r.tripLabel}`,
    `${t.dates} : ${formatDate(r.startDate)} → ${formatDate(r.endDate)}`,
    `${t.travelers} : ${r.travelers}`,
    `${t.vehicle} : ${r.vehicleName ?? t.none}`,
    `${t.lodging} : ${stays.join(', ') || t.none}`,
    `${t.options} : ${options.join(', ') || t.noneF}`,
    `${t.price} : ${formatNumber(r.totalEur)} € / ${formatNumber(r.totalMga)} Ar`,
    ...(r.message ? [`${t.message} : ${r.message}`] : []),
    '',
    t.thanks,
  ].join('\n');
}

const CONFIRMATION = {
  fr: {
    hello: (name: string) => `Bonjour ${name}, ici Ndao Voyage.`,
    done: (ref: string) => `Votre réservation ${ref} est confirmée.`,
    amount: 'Montant',
    follow: 'Suivre votre réservation',
    bye: 'Merci et à très bientôt !',
  },
  en: {
    hello: (name: string) => `Hello ${name}, this is Ndao Voyage.`,
    done: (ref: string) => `Your booking ${ref} is confirmed.`,
    amount: 'Amount',
    follow: 'Track your booking',
    bye: 'Thank you, see you soon!',
  },
};

/** Message que l'administrateur envoie au client une fois la réservation acceptée. */
export function confirmationMessage(r: Reservation, siteUrl: string) {
  const lang = r.locale === 'en' ? 'en' : 'fr';
  const t = TEXTS[lang];
  const c = CONFIRMATION[lang];
  const stays = r.stays.map((s) => `${s.name} (${formatDate(s.checkIn)} → ${formatDate(s.checkOut)})`);
  return [
    c.hello(r.customerName),
    '',
    c.done(r.reference),
    '',
    `${t.trip} : ${r.tripLabel}`,
    `${t.dates} : ${formatDate(r.startDate)} → ${formatDate(r.endDate)}`,
    `${t.travelers} : ${r.travelers}`,
    `${t.vehicle} : ${r.vehicleName ?? t.none}`,
    `${t.lodging} : ${stays.join(', ') || t.none}`,
    `${c.amount} : ${formatNumber(r.totalEur)} € / ${formatNumber(r.totalMga)} Ar`,
    ...(siteUrl ? ['', `${c.follow} : ${siteUrl}/suivi?ref=${r.reference}`] : []),
    '',
    c.bye,
  ].join('\n');
}

const REFUSAL = {
  fr: {
    hello: (name: string) => `Bonjour ${name}, ici Ndao Voyage.`,
    sorry: (ref: string) => `Nous ne pouvons malheureusement pas donner suite à votre demande ${ref}.`,
    UNAVAILABLE: 'Le véhicule ou l’hébergement demandé n’est pas disponible sur ces dates.',
    OTHER: 'Elle ne peut pas être réalisée dans les conditions demandées.',
    offer: 'Nous serions ravis de vous proposer une autre date ou une autre formule : dites-nous ce qui vous conviendrait.',
    site: 'Voir nos circuits',
    bye: 'Merci de votre confiance !',
  },
  en: {
    hello: (name: string) => `Hello ${name}, this is Ndao Voyage.`,
    sorry: (ref: string) => `Unfortunately we cannot follow up on your request ${ref}.`,
    UNAVAILABLE: 'The vehicle or accommodation you asked for is not available on these dates.',
    OTHER: 'It cannot be carried out under the requested conditions.',
    offer: 'We would be glad to offer you another date or option: let us know what would suit you.',
    site: 'See our tours',
    bye: 'Thank you for your trust!',
  },
};

export type RefusalReason = 'UNAVAILABLE' | 'OTHER';

/** Message envoyé au client quand sa demande est refusée (indisponibilité, doublon, etc.). */
export function refusalMessage(r: Reservation, reason: RefusalReason, siteUrl: string) {
  const lang = r.locale === 'en' ? 'en' : 'fr';
  const t = TEXTS[lang];
  const c = REFUSAL[lang];
  return [
    c.hello(r.customerName),
    '',
    c.sorry(r.reference),
    c[reason],
    '',
    `${t.trip} : ${r.tripLabel}`,
    `${t.dates} : ${formatDate(r.startDate)} → ${formatDate(r.endDate)}`,
    '',
    c.offer,
    ...(siteUrl ? ['', `${c.site} : ${siteUrl}/circuits`] : []),
    '',
    c.bye,
  ].join('\n');
}

export const whatsappLink =(phone: string, text: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
