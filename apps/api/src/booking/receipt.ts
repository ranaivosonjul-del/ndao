import PDFDocument from 'pdfkit';
import { ReservationStatus } from '../common/enums';
import { Reservation, SiteSettings } from '../database/entities';
import { balanceMga, paidMga } from './payments';
import { methodLabel } from './whatsapp';

const AZUR = '#327370';
const INK = '#1f2a2a';
const MUTED = '#667373';
const LINE = '#d9dfdd';

const fmt = (n: number) =>
  Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/** Les polices PDF intégrées n'ont pas les flèches : on les remplace pour ne pas afficher de signes étranges. */
const clean = (text: string) => text.replace(/\s*[→➜➔]\s*/g, ' > ');
const day = (d: string) => d.split('-').reverse().join('/');

const T = {
  fr: {
    quote: 'DEVIS',
    receipt: 'REÇU DE RÉSERVATION',
    reference: 'Référence',
    issued: 'Émis le',
    customer: 'Client',
    trip: 'Voyage',
    dates: 'Dates',
    travelers: 'Voyageurs',
    vehicle: 'Véhicule',
    lodging: 'Hébergement',
    none: 'aucun',
    description: 'Description',
    qty: 'Qté',
    amount: 'Montant',
    total: 'Total',
    deposit: 'Acompte demandé',
    payments: 'Paiements reçus',
    date: 'Date',
    method: 'Mode',
    paid: 'Total réglé',
    balance: 'Reste à payer',
    settled: 'Réservation entièrement réglée',
    payTo: 'Paiement par MVola au',
    inName: 'au nom de',
    motif: 'Indiquez la référence en motif du paiement.',
    status: 'Statut',
    statuses: {
      EN_ATTENTE_WHATSAPP: 'Demande reçue',
      DEVIS_ENVOYE: 'Devis envoyé',
      ACOMPTE_RECU: 'Acompte reçu',
      CONFIRMEE: 'Confirmée',
      ANNULEE: 'Annulée',
    } as Record<string, string>,
    thanks: 'Merci de votre confiance.',
    page: 'Page',
  },
  en: {
    quote: 'QUOTE',
    receipt: 'BOOKING RECEIPT',
    reference: 'Reference',
    issued: 'Issued on',
    customer: 'Customer',
    trip: 'Trip',
    dates: 'Dates',
    travelers: 'Travellers',
    vehicle: 'Vehicle',
    lodging: 'Accommodation',
    none: 'none',
    description: 'Description',
    qty: 'Qty',
    amount: 'Amount',
    total: 'Total',
    deposit: 'Deposit requested',
    payments: 'Payments received',
    date: 'Date',
    method: 'Method',
    paid: 'Total paid',
    balance: 'Balance due',
    settled: 'Booking fully paid',
    payTo: 'Payment by MVola to',
    inName: 'in the name of',
    motif: 'Please quote the reference as the payment reason.',
    status: 'Status',
    statuses: {
      EN_ATTENTE_WHATSAPP: 'Request received',
      DEVIS_ENVOYE: 'Quote sent',
      ACOMPTE_RECU: 'Deposit received',
      CONFIRMEE: 'Confirmed',
      ANNULEE: 'Cancelled',
    } as Record<string, string>,
    thanks: 'Thank you for your trust.',
    page: 'Page',
  },
};

interface Options {
  settings: SiteSettings;
  whatsappNumber: string;
  siteUrl: string;
  today: string;
}

/** Devis ou reçu au format PDF (A4), dans la langue du client. */
export function renderReceipt(r: Reservation, o: Options): Promise<Buffer> {
  const lang = r.locale === 'en' ? 'en' : 'fr';
  const t = T[lang];
  const isQuote = [ReservationStatus.PENDING_WHATSAPP, ReservationStatus.QUOTE_SENT].includes(r.status) && !r.payments.length;

  const eur = (n: number) => {
    const text = (Math.round(n * 100) / 100).toFixed(2).replace(/\.00$/, '');
    return `${lang === 'fr' ? text.replace('.', ',') : text} EUR`;
  };

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 48,
      info: { Title: `${isQuote ? t.quote : t.receipt} ${r.reference}`, Author: 'Ndao Voyage' },
    });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const bottom = doc.page.height - 70;
    const ensure = (height: number) => {
      if (doc.y + height > bottom) doc.addPage();
    };
    const rule = () => {
      doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.6).strokeColor(LINE).stroke();
      doc.moveDown(0.4);
    };
    const heading = (text: string) => {
      ensure(50);
      doc.moveDown(0.8).font('Helvetica-Bold').fontSize(10).fillColor(AZUR).text(text.toUpperCase(), left, doc.y);
      doc.moveDown(0.3);
      rule();
    };
    const pair = (label: string, value: string) => {
      ensure(18);
      const y = doc.y;
      doc.font('Helvetica').fontSize(10).fillColor(MUTED).text(label, left, y, { width: 110 });
      doc.font('Helvetica').fillColor(INK).text(value, left + 120, y, { width: width - 120 });
      doc.moveDown(0.25);
    };
    const row = (cells: [string, string, string], bold = false, color = INK) => {
      ensure(20);
      const y = doc.y;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(color);
      doc.text(cells[0], left, y, { width: width - 190 });
      const after = doc.y;
      doc.text(cells[1], left + width - 180, y, { width: 40, align: 'right' });
      doc.text(cells[2], left + width - 130, y, { width: 130, align: 'right' });
      doc.y = Math.max(after, y + 14);
      doc.moveDown(0.25);
    };

    // Bandeau
    doc.rect(0, 0, doc.page.width, 92).fill(AZUR);
    doc.font('Helvetica-Bold').fontSize(24).fillColor('#ffffff').text('Ndao Voyage', left, 30);
    doc.font('Helvetica').fontSize(10).fillColor('#e6f0ee').text('Madagascar', left, 60);
    doc.font('Helvetica-Bold').fontSize(14).fillColor('#ffffff').text(isQuote ? t.quote : t.receipt, left, 32, { width, align: 'right' });
    doc.font('Helvetica').fontSize(10).fillColor('#e6f0ee').text(`${t.reference} : ${r.reference}`, left, 54, { width, align: 'right' });
    doc.text(`${t.issued} ${day(o.today)}`, left, 68, { width, align: 'right' });
    doc.y = 116;

    heading(t.customer);
    pair(t.customer, r.customerName);
    pair('WhatsApp', r.customerPhone);
    if (r.customerEmail) pair('E-mail', r.customerEmail);
    pair(t.status, t.statuses[r.status] ?? r.status);

    heading(t.trip);
    pair(t.trip, clean(r.tripLabel));
    pair(t.dates, `${day(r.startDate)} - ${day(r.endDate)}`);
    pair(t.travelers, String(r.travelers));
    pair(t.vehicle, r.vehicleName ?? t.none);
    pair(t.lodging, r.stays.map((s) => `${s.name} (${day(s.checkIn)} - ${day(s.checkOut)})`).join(', ') || t.none);

    heading(t.amount);
    row([t.description, t.qty, `${t.amount} (EUR)`], true, MUTED);
    rule();
    for (const line of r.priceLines) {
      row([clean(lang === 'en' ? line.labelEn : line.labelFr), String(line.quantity), eur(line.totalEur)]);
    }
    rule();
    row([t.total, '', `${eur(r.totalEur)}`], true);
    row(['', '', `${fmt(r.totalMga)} Ar`], true);
    if (r.depositMga > 0) row([t.deposit, '', `${fmt(r.depositMga)} Ar`], false, MUTED);

    if (r.payments.length) {
      heading(t.payments);
      row([`${t.date} - ${t.method}`, '', 'Ar'], true, MUTED);
      rule();
      for (const p of r.payments) {
        row([`${day(p.receivedAt)} - ${methodLabel(p.method, lang)}${p.note ? ` (${p.note})` : ''}`, '', fmt(p.amountMga)]);
      }
      rule();
      row([t.paid, '', `${fmt(paidMga(r))} Ar`], true);
      const balance = balanceMga(r);
      if (balance > 0) row([t.balance, '', `${fmt(balance)} Ar`], true, AZUR);
      else {
        ensure(24);
        doc.moveDown(0.5).font('Helvetica-Bold').fontSize(11).fillColor(AZUR).text(t.settled, left, doc.y);
      }
    } else if (o.settings.mvolaNumber && r.status !== ReservationStatus.CANCELLED) {
      heading(t.deposit);
      const name = o.settings.mvolaName ? ` (${t.inName} ${o.settings.mvolaName})` : '';
      doc.font('Helvetica').fontSize(10).fillColor(INK).text(`${t.payTo} ${o.settings.mvolaNumber}${name}. ${t.motif}`, left, doc.y, { width });
    }

    // Pied de page : écrit dans la marge basse, sans déclencher de saut de page.
    doc.page.margins.bottom = 0;
    const footerY = doc.page.height - 56;
    doc.font('Helvetica').fontSize(9).fillColor(MUTED);
    doc.text(
      [t.thanks, `WhatsApp +${o.whatsappNumber}`, o.siteUrl].filter(Boolean).join('   -   '),
      left,
      footerY,
      { width, align: 'center', lineBreak: false },
    );
    doc.end();
  });
}
