import { Driver, Reservation, SiteSettings } from '../database/entities';
import { balanceMga, paidMga } from './payments';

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

const PAY = {
  fr: {
    paid: 'Déjà réglé',
    balance: 'Reste à payer',
    settled: 'Votre réservation est entièrement réglée.',
    balanceDue: 'Le solde est à régler au plus tard le jour du départ.',
  },
  en: {
    paid: 'Already paid',
    balance: 'Balance due',
    settled: 'Your booking is fully paid.',
    balanceDue: 'The balance is due no later than the day of departure.',
  },
};

/** Lignes « déjà réglé / reste à payer » (vides tant qu'aucun paiement n'est enregistré). */
function paymentSummary(r: Reservation, lang: 'fr' | 'en') {
  const paid = paidMga(r);
  if (paid <= 0) return [];
  const p = PAY[lang];
  const balance = balanceMga(r);
  return [
    `${p.paid} : ${formatNumber(paid)} Ar`,
    balance > 0 ? `${p.balance} : ${formatNumber(balance)} Ar` : p.settled,
  ];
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
    ...paymentSummary(r, lang),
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

const QUOTE = {
  fr: {
    hello: (name: string) => `Bonjour ${name}, ici Ndao Voyage.`,
    intro: (ref: string) => `Voici votre devis ${ref} :`,
    total: 'Montant total',
    deposit: (percent: number) => `Pour réserver, merci de verser un acompte de ${percent} %`,
    pay: 'Paiement par MVola',
    to: 'au numéro',
    inName: 'au nom de',
    motif: (ref: string) => `Indiquez la référence ${ref} en motif du paiement.`,
    proof: 'Envoyez-nous ensuite la capture du paiement ici. Vos dates sont bloquées dès réception de l’acompte.',
    follow: 'Suivre votre réservation',
    terms: 'Conditions de vente',
    bye: 'Merci de votre confiance !',
  },
  en: {
    hello: (name: string) => `Hello ${name}, this is Ndao Voyage.`,
    intro: (ref: string) => `Here is your quote ${ref}:`,
    total: 'Total amount',
    deposit: (percent: number) => `To book, please pay a ${percent}% deposit`,
    pay: 'Payment by MVola',
    to: 'to number',
    inName: 'in the name of',
    motif: (ref: string) => `Please quote the reference ${ref} as the payment reason.`,
    proof: 'Then send us the payment screenshot here. Your dates are held as soon as the deposit is received.',
    follow: 'Track your booking',
    terms: 'Terms of sale',
    bye: 'Thank you for your trust!',
  },
};

/** Devis envoyé au client : détail, acompte à verser et coordonnées MVola. */
export function quoteMessage(r: Reservation, settings: SiteSettings, siteUrl: string) {
  const lang = r.locale === 'en' ? 'en' : 'fr';
  const t = TEXTS[lang];
  const q = QUOTE[lang];
  const stays = r.stays.map((s) => `${s.name} (${formatDate(s.checkIn)} → ${formatDate(s.checkOut)})`);
  const number = settings.mvolaNumber + (settings.mvolaName ? ` (${q.inName} ${settings.mvolaName})` : '');
  return [
    q.hello(r.customerName),
    '',
    q.intro(r.reference),
    '',
    `${t.trip} : ${r.tripLabel}`,
    `${t.dates} : ${formatDate(r.startDate)} → ${formatDate(r.endDate)}`,
    `${t.travelers} : ${r.travelers}`,
    `${t.vehicle} : ${r.vehicleName ?? t.none}`,
    `${t.lodging} : ${stays.join(', ') || t.none}`,
    `${q.total} : ${formatNumber(r.totalEur)} € / ${formatNumber(r.totalMga)} Ar`,
    '',
    `${q.deposit(settings.depositPercent)} : ${formatNumber(r.depositMga)} Ar (≈ ${formatNumber(r.depositEur)} €)`,
    `${q.pay} ${q.to} ${number}.`,
    q.motif(r.reference),
    q.proof,
    ...(siteUrl ? ['', `${q.follow} : ${siteUrl}/suivi?ref=${r.reference}`, `${q.terms} : ${siteUrl}/conditions`] : []),
    '',
    q.bye,
  ].join('\n');
}

const RECEIVED = {
  fr: {
    hello: (name: string) => `Bonjour ${name}, ici Ndao Voyage.`,
    thanks: (amount: string, method: string, ref: string) =>
      `Nous avons bien reçu votre paiement de ${amount} Ar (${method}) pour la réservation ${ref}.`,
    held: 'Vos dates sont maintenant réservées pour vous.',
    follow: 'Suivre votre réservation',
    bye: 'Merci et à très bientôt !',
  },
  en: {
    hello: (name: string) => `Hello ${name}, this is Ndao Voyage.`,
    thanks: (amount: string, method: string, ref: string) =>
      `We have received your payment of ${amount} Ar (${method}) for booking ${ref}.`,
    held: 'Your dates are now held for you.',
    follow: 'Track your booking',
    bye: 'Thank you, see you soon!',
  },
};

const METHOD_LABEL: Record<string, { fr: string; en: string }> = {
  MVOLA: { fr: 'MVola', en: 'MVola' },
  ORANGE_MONEY: { fr: 'Orange Money', en: 'Orange Money' },
  AIRTEL_MONEY: { fr: 'Airtel Money', en: 'Airtel Money' },
  VIREMENT: { fr: 'virement', en: 'bank transfer' },
  ESPECES: { fr: 'espèces', en: 'cash' },
  AUTRE: { fr: 'autre', en: 'other' },
};
export const methodLabel = (method: string, lang: 'fr' | 'en') => METHOD_LABEL[method]?.[lang] ?? method;

/** Accusé de réception envoyé au client après l'enregistrement d'un paiement. */
export function paymentReceivedMessage(r: Reservation, amountMga: number, method: string, siteUrl: string) {
  const lang = r.locale === 'en' ? 'en' : 'fr';
  const m = RECEIVED[lang];
  return [
    m.hello(r.customerName),
    '',
    m.thanks(formatNumber(amountMga), methodLabel(method, lang), r.reference),
    m.held,
    ...paymentSummary(r, lang),
    ...(balanceMga(r) > 0 ? [PAY[lang].balanceDue] : []),
    ...(siteUrl ? ['', `${m.follow} : ${siteUrl}/suivi?ref=${r.reference}`] : []),
    '',
    m.bye,
  ].join('\n');
}

/** Fiche de mission envoyée au chauffeur (en français). */
export function driverMessage(r: Reservation, driver: Driver) {
  const stays = r.stays.map((s) => `${s.name} (${formatDate(s.checkIn)} → ${formatDate(s.checkOut)})`);
  return [
    `Bonjour ${driver.fullName.split(' ')[0]}, nouvelle mission Ndao Voyage ${r.reference}.`,
    '',
    `Client : ${r.customerName} (${r.customerPhone})`,
    `Voyage : ${r.tripLabel}`,
    `Dates : ${formatDate(r.startDate)} → ${formatDate(r.endDate)}`,
    `Voyageurs : ${r.travelers}`,
    `Véhicule : ${r.vehicleName ?? 'à préciser'}`,
    `Hébergement : ${stays.join(', ') || 'aucun'}`,
    ...(r.message ? [`Message du client : ${r.message}`] : []),
    '',
    'Merci de confirmer que vous êtes disponible.',
  ].join('\n');
}

const REVIEW = {
  fr: {
    hello: (name: string) => `Bonjour ${name}, ici Ndao Voyage.`,
    thanks: 'Merci d’avoir voyagé avec nous ! Votre avis compte beaucoup : il aide d’autres voyageurs à nous choisir.',
    how: 'Il suffit de 30 secondes : ouvrez votre suivi, saisissez votre numéro et laissez votre avis.',
    bye: 'Merci !',
  },
  en: {
    hello: (name: string) => `Hello ${name}, this is Ndao Voyage.`,
    thanks: 'Thank you for travelling with us! Your opinion matters: it helps other travellers choose us.',
    how: 'It takes 30 seconds: open your tracking page, enter your phone number and leave your review.',
    bye: 'Thank you!',
  },
};

/** Demande d'avis envoyée au client après son voyage. */
export function reviewRequestMessage(r: Reservation, siteUrl: string) {
  const lang = r.locale === 'en' ? 'en' : 'fr';
  const m = REVIEW[lang];
  return [
    m.hello(r.customerName),
    '',
    m.thanks,
    m.how,
    ...(siteUrl ? ['', `${siteUrl}/suivi?ref=${r.reference}`] : []),
    '',
    m.bye,
  ].join('\n');
}

export const whatsappLink = (phone: string, text: string) =>
  `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
