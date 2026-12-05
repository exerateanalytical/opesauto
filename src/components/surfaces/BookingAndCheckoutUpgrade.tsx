import React, { useEffect, useMemo, useState } from 'react';
import {
  ErpUnifiedStore,
  LiveBookingRecord,
  useErpStore,
} from '../../store/ErpUnifiedStore';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatDoualaDateTime, formatXaf } from '../../i18n/translations';
import { FeedbackBanner, StatusLabel } from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import {
  Award,
  Bus,
  CheckCircle2,
  Clock,
  Luggage,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tag,
  Ticket,
  XCircle,
} from 'lucide-react';

export interface EnhancedCheckoutPanelProps {
  tripId?: string | null;
  initialSeat: string;
  initialPaxName: string;
  initialPaxPhone: string;
  channel: 'PUBLIC-WEB' | 'CUSTOMER-PWA';
  locale: LocaleCode;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
  onNavigateRoute: (route: string) => void;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

export const EnhancedCheckoutPanel: React.FC<EnhancedCheckoutPanelProps> = ({
  tripId,
  initialSeat,
  initialPaxName,
  initialPaxPhone,
  channel,
  locale,
  onOpenDocument,
  onNavigateRoute,
  onRecordAudit,
}) => {
  const store = useErpStore();
  const trip = store.trips.find((t) => t.id === tripId) || store.trips[0];

  const [selectedSeats, setSelectedSeats] = useState<string[]>(() => [initialSeat || '05C']);
  const [tripType, setTripType] = useState<'ONE_WAY' | 'ROUND_TRIP'>('ONE_WAY');
  const [paxName, setPaxName] = useState(initialPaxName || 'Jean-Marc Mbida');
  const [paxIdDoc, setPaxIdDoc] = useState('CNI 118492031');
  const [paxPhone, setPaxPhone] = useState(initialPaxPhone || '+237 677 41 22 90');
  const [emergencyContact, setEmergencyContact] = useState('+237 699 10 44 82');
  const [tier, setTier] = useState<'ADULT' | 'CHILD' | 'INFANT'>('ADULT');
  const [extraBags, setExtraBags] = useState<number>(0);
  const [promoCode, setPromoCode] = useState<string>('');
  const [redeemPoints, setRedeemPoints] = useState<boolean>(false);
  const [holdSecondsLeft, setHoldSecondsLeft] = useState<number>(600);
  const [pollingState, setPollingState] = useState<'IDLE' | 'AWAITING_USSD' | 'CONFIRMED'>('IDLE');
  const [confirmedBooking, setConfirmedBooking] = useState<LiveBookingRecord | null>(null);
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  // 10-minute seat hold countdown timer
  useEffect(() => {
    if (pollingState === 'CONFIRMED') return;
    const timer = window.setInterval(() => {
      setHoldSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [pollingState]);

  const availableSeats = useMemo(() => {
    const taken = new Set([...trip.occupiedSeats, ...trip.blockedSeats]);
    const list: string[] = [];
    for (let r = 1; r <= 12; r++) {
      for (const col of ['A', 'B', 'C', 'D']) {
        const code = `${String(r).padStart(2, '0')}${col}`;
        if (!taken.has(code)) list.push(code);
      }
    }
    return list.slice(0, 18);
  }, [trip]);

  const toggleSeat = (seat: string) => {
    setSelectedSeats((prev) => {
      if (prev.includes(seat)) {
        return prev.length > 1 ? prev.filter((s) => s !== seat) : prev;
      }
      if (prev.length >= 5) return prev;
      return [...prev, seat];
    });
  };

  const pricing = useMemo(() => {
    const tierFactor = tier === 'ADULT' ? 1 : tier === 'CHILD' ? 0.5 : 0.15;
    const tripMult = tripType === 'ROUND_TRIP' ? 1.9 : 1;
    const seatsTotal = Math.round(trip.fareXaf * tierFactor * selectedSeats.length * tripMult);
    const bagsTotal = extraBags * 2500;
    const subtotal = seatsTotal + bagsTotal;
    const promoUpper = promoCode.trim().toUpperCase();
    const matchedCampaign = store.promoCampaigns.find(
      (c) => c.active && c.code.toUpperCase() === promoUpper
    );
    const matchedVoucher = store.loyaltyVouchers.find(
      (v) => !v.used && v.code.toUpperCase() === promoUpper
    );
    const promoDiscount = matchedCampaign
      ? Math.round(subtotal * (matchedCampaign.discountPct / 100))
      : promoUpper === 'CAM2026'
        ? Math.min(2000, subtotal)
        : matchedVoucher
          ? Math.min(matchedVoucher.discountXaf, subtotal)
          : 0;
    const pointsToUse = redeemPoints ? Math.min(store.customerLoyaltyPoints, 1000) : 0;
    const pointsDiscount = pointsToUse; // 1 pt = 1 XAF
    const discount = Math.min(subtotal, promoDiscount + pointsDiscount);
    const total = Math.max(0, subtotal - discount);
    const vatIncluded = Math.round((total * 0.1925) / 1.1925);
    return {
      seatsTotal,
      bagsTotal,
      subtotal,
      promoDiscount,
      pointsToUse,
      discount,
      total,
      vatIncluded,
      matchedVoucherCode: matchedVoucher?.code,
      matchedCampaignCode: matchedCampaign?.code,
    };
  }, [
    trip.fareXaf,
    tier,
    selectedSeats.length,
    tripType,
    extraBags,
    promoCode,
    redeemPoints,
    store.customerLoyaltyPoints,
    store.loyaltyVouchers,
    store.promoCampaigns,
  ]);

  const handleInitiatePayment = (provider: 'MTN_MOMO' | 'ORANGE_MONEY' | 'TRAVEL_PASS') => {
    if (holdSecondsLeft === 0) {
      setBanner({ tone: 'danger', text: 'Votre blocage de siège (10 min) a expiré. Cliquez sur "Réinitialiser" pour continuer.' });
      return;
    }
    if (!paxName.trim() || !paxIdDoc.trim() || !paxPhone.trim()) {
      setBanner({ tone: 'danger', text: 'Nom complet, N° CNI/Passeport (obligatoire manifeste MINTRANS) et téléphone sont requis.' });
      return;
    }
    if (provider === 'TRAVEL_PASS') {
      if (store.customerPass.remainingTrips < selectedSeats.length) {
        setBanner({
          tone: 'danger',
          text: `Solde Pass insuffisant (${store.customerPass.remainingTrips} trajet(s) restant(s) pour ${selectedSeats.length} siège(s)). Rechargez votre Pass dans "Travel Pass".`,
        });
        return;
      }
      const booking = ErpUnifiedStore.createBookingWithGlSync({
        tripId: trip.id,
        seats: selectedSeats,
        tripType,
        passengerName: paxName.trim(),
        passengerIdDoc: paxIdDoc.trim(),
        passengerPhone: paxPhone.trim(),
        emergencyContact: emergencyContact.trim(),
        passengerTier: tier,
        extraBags,
        promoCode: promoCode.trim().toUpperCase(),
        loyaltyPointsRedeemed: 0,
        subtotalXaf: pricing.subtotal,
        discountXaf: pricing.subtotal,
        totalPaidXaf: 0,
        paymentMethod: 'TRAVEL_PASS',
        channel,
      });
      setConfirmedBooking(booking);
      setPollingState('CONFIRMED');
      onRecordAudit({
        eventKey: `BK-${Date.now().toString().slice(-5)}`,
        actor: paxPhone,
        role: channel === 'CUSTOMER-PWA' ? 'CUSTOMER' : 'PUBLIC',
        command: 'booking.checkout.travel_pass',
        decision: 'ALLOW',
        reason: `${booking.ticketRef}_PASS_${store.customerPass.passId}_SEATS_${selectedSeats.join('-')}`,
      });
      setBanner({
        tone: 'success',
        text: `Billet ${booking.ticketRef} validé par Pass Voyage (${store.customerPass.passId}) — ${selectedSeats.length} trajet(s) déduit(s) et sièges synchronisés.`,
      });
      return;
    }

    setPollingState('AWAITING_USSD');
    setBanner({
      tone: 'info',
      text: `Push USSD ${provider === 'MTN_MOMO' ? 'MTN MoMo (*126#)' : 'Orange Money (#150#)'} envoyé vers ${paxPhone} — Vérification webhook en cours...`,
    });

    window.setTimeout(() => {
      const booking = ErpUnifiedStore.createBookingWithGlSync({
        tripId: trip.id,
        seats: selectedSeats,
        tripType,
        passengerName: paxName.trim(),
        passengerIdDoc: paxIdDoc.trim(),
        passengerPhone: paxPhone.trim(),
        emergencyContact: emergencyContact.trim(),
        passengerTier: tier,
        extraBags,
        promoCode: promoCode.trim().toUpperCase(),
        loyaltyPointsRedeemed: pricing.pointsToUse,
        subtotalXaf: pricing.subtotal,
        discountXaf: pricing.discount,
        totalPaidXaf: pricing.total,
        paymentMethod: provider,
        channel,
      });
      setConfirmedBooking(booking);
      setPollingState('CONFIRMED');
      onRecordAudit({
        eventKey: `BK-${Date.now().toString().slice(-5)}`,
        actor: paxPhone,
        role: channel === 'CUSTOMER-PWA' ? 'CUSTOMER' : 'PUBLIC',
        command: `booking.checkout.${provider.toLowerCase()}`,
        decision: 'ALLOW',
        reason: `${booking.ticketRef}_SEATS_${selectedSeats.join('-')}_GL_${booking.postedJournalNo}`,
      });
      setBanner({
        tone: 'success',
        text: `Paiement confirmé ! Billet ${booking.ticketRef} émis (${selectedSeats.join(', ')}), ajouté à "Mes Réservations" et comptabilisé au Grand Livre (${booking.postedJournalNo}).`,
      });
    }, 900);
  };

  const mins = String(Math.floor(holdSecondsLeft / 60)).padStart(2, '0');
  const secs = String(holdSecondsLeft % 60).padStart(2, '0');

  return (
    <div className="erp-panel p-5 space-y-5 text-sm">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF2F6] pb-3">
        <div>
          <h2 className="text-lg font-bold text-[#172B3A]">
            Réservation Multi-Sièges &amp; Paiement Mobile Money — {trip.originCity} → {trip.destCity}
          </h2>
          <p className="text-xs text-[#465A69]">
            Départ {trip.tripCode} · {formatDoualaDateTime(trip.departureIso, locale)} · Manifeste conforme MINTRANS (CNI/Passeport)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusLabel
            tone={holdSecondsLeft > 120 ? 'info' : 'danger'}
            label={`Sièges bloqués : ${mins}:${secs}`}
          />
          {holdSecondsLeft === 0 && (
            <button type="button" onClick={() => setHoldSecondsLeft(600)} className="erp-btn-secondary min-h-[30px] px-2 text-xs">
              Réinitialiser
            </button>
          )}
        </div>
      </div>

      {pollingState === 'CONFIRMED' && confirmedBooking ? (
        <div className="erp-panel-muted p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[#176448] font-bold">
              <CheckCircle2 className="w-5 h-5" />
              <span>Billet Électronique Confirmé — {confirmedBooking.ticketRef}</span>
            </div>
            <StatusLabel tone="success" label={`GL Auto: ${confirmedBooking.postedJournalNo}`} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs bg-white p-3.5 rounded-[6px] border border-[#D6DFE7] tabular-nums">
            <div><span className="text-[#465A69]">Passager / CNI :</span><div className="font-bold">{confirmedBooking.passengerName} ({confirmedBooking.passengerIdDoc})</div></div>
            <div><span className="text-[#465A69]">Sièges &amp; Type :</span><div className="font-bold">{confirmedBooking.seats.join(', ')} · {confirmedBooking.tripType}</div></div>
            <div><span className="text-[#465A69]">Payé (TVA 19.25% incl.) :</span><div className="font-bold text-[#17446B]">{formatXaf(confirmedBooking.totalPaidXaf, locale)}</div></div>
          </div>
          <div className="flex flex-wrap gap-2">
            {onOpenDocument && (
              <button
                type="button"
                onClick={() =>
                  onOpenDocument({
                    kind: 'BOARDING_PASS',
                    docRef: confirmedBooking.ticketRef,
                    recipientTitle: confirmedBooking.passengerName,
                    recipientSubtitle: `Pièce d’identité: ${confirmedBooking.passengerIdDoc} · Urgence: ${confirmedBooking.emergencyContact}`,
                    subjectLine: `Billet & Facture TVA — ${confirmedBooking.routeLabel}`,
                    issueDate: confirmedBooking.createdAtIso.slice(0, 10),
                    validUntilOrPeriod: confirmedBooking.tripCode,
                    lineItems: [
                      { description: `Billet(s) ${confirmedBooking.tripType} — Sièges ${confirmedBooking.seats.join(', ')}`, qty: confirmedBooking.seats.length, unitPriceXaf: Math.round(confirmedBooking.totalPaidXaf / confirmedBooking.seats.length), totalXaf: confirmedBooking.totalPaidXaf },
                    ],
                    notes: `TVA Cameroun (19.25%) incluse : ${formatXaf(confirmedBooking.vatXaf, locale)} · Journal GL ${confirmedBooking.postedJournalNo}.`,
                  })
                }
                className="erp-btn-primary text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                <span>Télécharger Facture TVA &amp; Billet PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateRoute(channel === 'CUSTOMER-PWA' ? '/account/bookings' : '/')}
              className="erp-btn-secondary text-xs"
            >
              Voir Mes Réservations
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            {/* Trip Type + Multi-Seat Picker */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#172B3A]">1. Sélection Multi-Sièges (max 5) — Sélectionnés : {selectedSeats.join(', ')}</span>
                <div className="flex gap-1.5 text-xs">
                  {(['ONE_WAY', 'ROUND_TRIP'] as const).map((tt) => (
                    <button
                      key={tt}
                      type="button"
                      onClick={() => setTripType(tt)}
                      className={`px-2.5 py-1 rounded-[5px] border font-semibold ${
                        tripType === tt ? 'bg-[#17446B] text-white border-[#17446B]' : 'bg-white border-[#D6DFE7]'
                      }`}
                    >
                      {tt === 'ONE_WAY' ? 'Aller Simple' : 'Aller-Retour (-5%)'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {availableSeats.map((s) => {
                  const chosen = selectedSeats.includes(s);
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => toggleSeat(s)}
                      className={`min-w-[46px] min-h-[34px] text-xs font-mono font-bold rounded-[5px] border ${
                        chosen ? 'bg-[#17446B] text-white border-[#17446B]' : 'bg-[#F6F8FA] text-[#172B3A] border-[#D6DFE7] hover:bg-[#EAF2FA]'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Passenger Manifest Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#EDF2F6]">
              <div>
                <label className="block font-semibold text-[#465A69] mb-1">Nom Complet Passager *</label>
                <input value={paxName} onChange={(e) => setPaxName(e.target.value)} className="erp-input w-full min-h-[38px]" required />
              </div>
              <div>
                <label className="block font-semibold text-[#465A69] mb-1">N° CNI / Passeport (Obligatoire) *</label>
                <input value={paxIdDoc} onChange={(e) => setPaxIdDoc(e.target.value)} placeholder="CNI 118..." className="erp-input w-full min-h-[38px] font-mono" required />
              </div>
              <div>
                <label className="block font-semibold text-[#465A69] mb-1">Téléphone Mobile Money *</label>
                <input type="tel" value={paxPhone} onChange={(e) => setPaxPhone(e.target.value)} className="erp-input w-full min-h-[38px] tabular-nums" required />
              </div>
              <div>
                <label className="block font-semibold text-[#465A69] mb-1">Contact d&apos;Urgence</label>
                <input type="tel" value={emergencyContact} onChange={(e) => setEmergencyContact(e.target.value)} className="erp-input w-full min-h-[38px] tabular-nums" />
              </div>
              <div>
                <label className="block font-semibold text-[#465A69] mb-1">Tarif Passager</label>
                <select value={tier} onChange={(e) => setTier(e.target.value as 'ADULT' | 'CHILD' | 'INFANT')} className="erp-input w-full min-h-[38px]">
                  <option value="ADULT">Adulte (100%)</option>
                  <option value="CHILD">Enfant 3–12 ans (-50%)</option>
                  <option value="INFANT">Bébé &lt; 3 ans (-85%)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#465A69] mb-1">
                  <Luggage className="w-3.5 h-3.5 inline mr-1" /> Bagages Supplémentaires (+2 500 XAF)
                </label>
                <input type="number" min={0} max={6} value={extraBags} onChange={(e) => setExtraBags(Math.max(0, Number(e.target.value)))} className="erp-input w-full min-h-[38px] tabular-nums" />
              </div>
            </div>

            {/* Promo Code & Loyalty Points */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-[#EDF2F6] items-center">
              <div>
                <label className="block font-semibold text-[#465A69] mb-1">
                  <Tag className="w-3.5 h-3.5 inline mr-1" /> Code Promo ({store.promoCampaigns.filter((c) => c.active).map((c) => `${c.code} -${c.discountPct}%`).join(', ') || 'VIP10'})
                </label>
                <input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="VIP10 / NOEL2026" className="erp-input w-full min-h-[36px] uppercase font-mono" />
              </div>
              <label className="inline-flex items-center gap-2 p-2.5 border border-[#D6DFE7] rounded-[6px] bg-[#F6F8FA] cursor-pointer mt-4 sm:mt-5">
                <input type="checkbox" checked={redeemPoints} onChange={(e) => setRedeemPoints(e.target.checked)} />
                <span>
                  <Award className="w-3.5 h-3.5 inline text-[#C26D1F] mr-1" />
                  Utiliser {Math.min(store.customerLoyaltyPoints, 1000)} pts fidélité (Solde : {store.customerLoyaltyPoints} pts)
                </span>
              </label>
            </div>
          </div>

          {/* Summary & Payment Actions */}
          <div className="erp-panel-muted p-4 space-y-3 flex flex-col justify-between text-xs tabular-nums">
            <div className="space-y-2">
              <div className="font-bold text-sm text-[#172B3A] border-b border-[#D6DFE7] pb-2">Récapitulatif Tarifaire</div>
              <div className="flex justify-between"><span>Sièges ({selectedSeats.length}× {tripType})</span><strong>{formatXaf(pricing.seatsTotal, locale)}</strong></div>
              <div className="flex justify-between"><span>Bagages supp. ({extraBags})</span><strong>{formatXaf(pricing.bagsTotal, locale)}</strong></div>
              {pricing.discount > 0 && (
                <div className="flex justify-between text-[#176448]"><span>Remises &amp; Fidélité</span><strong>-{formatXaf(pricing.discount, locale)}</strong></div>
              )}
              <div className="flex justify-between text-[#465A69]"><span>Dont TVA Cameroun (19.25%)</span><span>{formatXaf(pricing.vatIncluded, locale)}</span></div>
              <div className="flex justify-between text-base font-bold text-[#17446B] border-t border-[#D6DFE7] pt-2">
                <span>TOTAL À PAYER</span>
                <span>{formatXaf(pricing.total, locale)}</span>
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <button
                type="button"
                disabled={pollingState === 'AWAITING_USSD'}
                onClick={() => handleInitiatePayment('MTN_MOMO')}
                className="erp-btn-primary w-full min-h-[42px] text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Smartphone className="w-4 h-4" />
                <span>{pollingState === 'AWAITING_USSD' ? 'Confirmation USSD...' : 'Payer avec MTN MoMo'}</span>
              </button>
              <button
                type="button"
                disabled={pollingState === 'AWAITING_USSD'}
                onClick={() => handleInitiatePayment('ORANGE_MONEY')}
                className="erp-btn-secondary w-full min-h-[42px] text-xs inline-flex items-center justify-center gap-1.5"
              >
                <Smartphone className="w-4 h-4 text-[#C26D1F]" />
                <span>Payer avec Orange Money</span>
              </button>
              <button
                type="button"
                disabled={pollingState === 'AWAITING_USSD' || store.customerPass.remainingTrips < selectedSeats.length}
                onClick={() => handleInitiatePayment('TRAVEL_PASS')}
                className="erp-btn-secondary w-full min-h-[42px] text-xs inline-flex items-center justify-center gap-1.5 border-[#176448] text-[#176448] disabled:opacity-50"
              >
                <Ticket className="w-4 h-4 text-[#176448]" />
                <span>Payer avec Mon Pass (-{selectedSeats.length} · Solde: {store.customerPass.remainingTrips})</span>
              </button>
              <div className="text-[11px] text-[#465A69] flex items-center gap-1 justify-center">
                <ShieldCheck className="w-3.5 h-3.5 text-[#176448]" />
                <span>Synchronisation auto Sièges + Client + GL</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export interface CustomerLiveBookingsPanelProps {
  locale: LocaleCode;
  onBookNew: () => void;
  onShowQr: (ticketRef: string) => void;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
}

export const CustomerLiveBookingsPanel: React.FC<CustomerLiveBookingsPanelProps> = ({
  locale,
  onBookNew,
  onShowQr,
  onOpenDocument,
}) => {
  const store = useErpStore();
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'warning' | 'info'; text: string } | null>(null);

  const handleRequestAction = (id: string, nextStatus: 'RESCHEDULE_REQUESTED') => {
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      bookings: prev.bookings.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)),
    }));
    setFeedback({
      tone: 'info',
      text: 'Demande de reprogrammation / changement de siège transmise au guichet.',
    });
  };

  const handleCancelAndRefund = (id: string) => {
    const res = ErpUnifiedStore.cancelAndRefundBooking(id, 'CUSTOMER');
    if (res.ok) {
      setFeedback({
        tone: 'success',
        text: `Billet annulé & remboursé : sièges libérés sur le départ, avoir comptable posté au Grand Livre (${res.journalNo}) et dossier M41 ouvert.`,
      });
    }
  };

  return (
    <div className="erp-panel p-5 space-y-4 text-sm">
      {feedback && <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#172B3A] inline-flex items-center gap-2">
            <Ticket className="w-5 h-5 text-[#17446B]" aria-hidden="true" />
            <span>Mes Réservations &amp; Billets Live ({store.bookings.length})</span>
          </h2>
          <div className="text-xs text-[#465A69] flex items-center gap-2 mt-0.5">
            <Award className="w-3.5 h-3.5 text-[#C26D1F]" />
            <span>Solde Fidélité : <strong className="tabular-nums text-[#17446B]">{store.customerLoyaltyPoints} pts</strong></span>
            <span>·</span>
            <Clock className="w-3.5 h-3.5 text-[#176448]" />
            <span>Alertes retard en direct activées</span>
          </div>
        </div>
        <button type="button" onClick={onBookNew} className="erp-btn-primary text-xs inline-flex items-center gap-1.5">
          <Bus className="w-4 h-4" aria-hidden="true" />
          <span>Nouvelle Réservation</span>
        </button>
      </div>

      <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px]">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#EDF2F6] text-[#465A69]">
            <tr>
              <th className="p-3 font-semibold">Billet / PNR</th>
              <th className="p-3 font-semibold">Trajet &amp; Passager (CNI)</th>
              <th className="p-3 font-semibold">Sièges</th>
              <th className="p-3 font-semibold text-right">Montant TTC</th>
              <th className="p-3 font-semibold text-center">Statut</th>
              <th className="p-3 font-semibold text-center">Self-Service &amp; Facture TVA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2F6] bg-white tabular-nums">
            {store.bookings.map((bk) => (
              <tr key={bk.id} className="hover:bg-[#F6F8FA]">
                <td className="p-3 font-mono font-bold text-[#17446B]">
                  <div>{bk.ticketRef}</div>
                  <div className="text-[10px] text-[#465A69]">{bk.paymentMethod}</div>
                </td>
                <td className="p-3">
                  <div className="font-bold text-[#172B3A]">{bk.routeLabel}</div>
                  <div className="text-[11px] text-[#465A69]">{bk.passengerName} · {bk.passengerIdDoc}</div>
                </td>
                <td className="p-3 font-mono font-bold">{bk.seats.join(', ')}</td>
                <td className="p-3 text-right font-bold">{formatXaf(bk.totalPaidXaf, locale)}</td>
                <td className="p-3 text-center">
                  <StatusLabel
                    tone={
                      bk.status === 'CONFIRMED' || bk.status === 'BOARDED'
                        ? 'success'
                        : bk.status === 'REFUND_REQUESTED' || bk.status === 'CANCELLED'
                          ? 'danger'
                          : 'warning'
                    }
                    label={bk.status.replace(/_/g, ' ')}
                  />
                </td>
                <td className="p-3 text-center whitespace-nowrap space-x-1">
                  <button type="button" onClick={() => onShowQr(bk.ticketRef)} className="erp-btn-secondary min-h-[28px] px-2 text-[11px] inline-flex items-center gap-1">
                    <QrCode className="w-3 h-3" />
                    <span>QR</span>
                  </button>
                  {onOpenDocument && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenDocument({
                          kind: 'BOARDING_PASS',
                          docRef: bk.ticketRef,
                          recipientTitle: bk.passengerName,
                          recipientSubtitle: `Pièce ID: ${bk.passengerIdDoc} · ${bk.passengerPhone}`,
                          subjectLine: `Facture TVA (19.25%) & Billet — ${bk.routeLabel}`,
                          issueDate: bk.createdAtIso.slice(0, 10),
                          validUntilOrPeriod: bk.tripCode,
                          lineItems: [
                            { description: `Transport ${bk.routeLabel} (${bk.seats.join(', ')})`, qty: bk.seats.length, unitPriceXaf: Math.round(bk.totalPaidXaf / Math.max(1, bk.seats.length)), totalXaf: bk.totalPaidXaf },
                          ],
                          notes: `TVA 19.25% incluse: ${formatXaf(bk.vatXaf, locale)} · Écriture GL: ${bk.postedJournalNo || 'LIVE'}.`,
                        })
                      }
                      className="erp-btn-secondary min-h-[28px] px-2 text-[11px] inline-flex items-center gap-1"
                    >
                      <Printer className="w-3 h-3" />
                      <span>Facture TVA</span>
                    </button>
                  )}
                  {bk.status === 'CONFIRMED' && (
                    <>
                      <button type="button" onClick={() => handleRequestAction(bk.id, 'RESCHEDULE_REQUESTED')} className="erp-btn-secondary min-h-[28px] px-2 text-[11px] inline-flex items-center gap-1">
                        <RefreshCw className="w-3 h-3 text-[#17446B]" />
                        <span>Modifier</span>
                      </button>
                      <button type="button" onClick={() => handleCancelAndRefund(bk.id)} className="erp-btn-secondary min-h-[28px] px-2 text-[11px] inline-flex items-center gap-1">
                        <XCircle className="w-3 h-3 text-[#A12222]" />
                        <span>Annuler &amp; Rembourser</span>
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
