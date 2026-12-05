import React, { useState, useEffect } from 'react';
import { SPEC_DATA } from '../../data/generatedSpec';
import {
  SYNTHETIC_TRIPS,
  SYNTHETIC_PARCELS,
  SYNTHETIC_BRANCHES,
  SYNTHETIC_EMPLOYEES,
  SYNTHETIC_WORK_ORDERS,
  SYNTHETIC_CORRIDORS,
  PARCEL_TIMELINES,
  EMPLOYEE_360_MAP,
  lookupVerificationRecord,
  AuditChainEntry,
} from '../../data/domainSeedData';
import { LocaleCode, formatXaf, formatDoualaDateTime, t } from '../../i18n/translations';
import {
  SeatMapAndList,
  ReceiptPreview,
  StatusLabel,
  AutoSaveStatusIndicator,
  FeedbackBanner,
  AgencyLetterheadConfig,
  OfficialLetterheadBanner,
  OfficialStampAndSignatureBlock,
  QuickPopupModal,
} from '../ui/SharedPrimitives';
import { useAutoSaveForm } from '../../hooks/useAutoSaveForm';
import { QrCodeDisplay } from '../ui/QrCodeDisplay';
import {
  DocumentTemplatePayload,
  triggerInlineReceiptPrint,
} from '../documents/DocumentTemplateModal';
import {
  BackendConnectionStatus,
  createIdempotencyKey,
  executeModuleCommandApi,
  fetchPublicParcelApi,
  initiatePaymentApi,
  issueCashTicketApi,
  submitBlindCashCountApi,
  transitionParcelCustodyApi,
} from '../../api/erpClient';
import {
  Printer,
  Search,
  CheckCircle2,
  ShieldAlert,
  Ticket,
  Package,
  LockKeyhole,
  Banknote,
  Smartphone,
  Bus,
  MapPin,
  Armchair,
  ShieldCheck,
  Building2,
  CreditCard,
  Headphones,
  Award,
  Home,
  Wrench,
  CalendarPlus,
  FileText,
  ArrowRight,
  Clock,
  Bell,
  QrCode,
  UserCheck,
  PhoneCall,
  Mail,
  Cpu,
  Compass,
  Wifi,
} from 'lucide-react';
import heroVipCoachImg from '../../assets/images/hero_vip_coach_1796374357849.jpg';
import techDispatchHubImg from '../../assets/images/tech_dispatch_hub_1796374358787.jpg';
import vipCabinInteriorImg from '../../assets/images/vip_cabin_interior_1796374359722.jpg';
import {
  EmployeePortalWorkspace,
  EmployeePortalSection,
} from './EmployeePortalWorkspace';
import {
  EnhancedCheckoutPanel,
  CustomerLiveBookingsPanel,
} from './BookingAndCheckoutUpgrade';
import {
  DriverDutyWorkspace,
  HostessOnboardWorkspace,
  ReceptionistFrontDeskWorkspace,
  WorkshopSeparatedWorkspace,
  LogisticsSeparatedWorkspace,
  CashierPosControlStrip,
} from './DedicatedRoleWorkspaces';
import { ErpUnifiedStore, useErpStore } from '../../store/ErpUnifiedStore';

export type AppSurfaceId =
  | 'WEB-ERP'
  | 'AGENCY-POS'
  | 'PUBLIC-WEB'
  | 'CUSTOMER-PWA'
  | 'CREW-WORKSPACE'
  | 'RECEPTION-WORKSPACE'
  | 'LOGISTICS-WORKSPACE'
  | 'WORKSHOP-WORKSPACE'
  | 'EMPLOYEE-SELF-SERVICE';

type AuditRecorder = (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;

export const AgencyPosSurface: React.FC<{
  branchId: string;
  roleCode: string;
  locale: LocaleCode;
  isOffline: boolean;
  backendStatus?: BackendConnectionStatus;
  letterhead?: AgencyLetterheadConfig;
  formDrafts?: Record<string, Record<string, string>>;
  onSaveDraft?: (draftKey: string, values: Record<string, string>) => void;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
  onVerifyQr?: (docRef: string, docType: string) => void;
  onRecordAudit: AuditRecorder;
}> = ({
  branchId,
  roleCode,
  locale,
  isOffline,
  backendStatus = 'UNAVAILABLE_IN_PREVIEW',
  letterhead,
  formDrafts,
  onSaveDraft,
  onOpenDocument,
  onVerifyQr,
  onRecordAudit,
}) => {
  const store = useErpStore();
  const [posTab, setPosTab] = useState<'TICKETING' | 'PARCELS' | 'SHIFT_CLOSE'>('TICKETING');
  const [issuedPnr, setIssuedPnr] = useState<{ pnr: string; duplicate: boolean } | null>(null);
  const [issuedWaybill, setIssuedWaybill] = useState<{ wb: string; sender: string; recipient: string; dest: string; fee: number } | null>(null);
  const [posBanner, setPosBanner] = useState<{ tone: 'danger' | 'success' | 'warning'; text: string } | null>(null);
  const [shiftClosed, setShiftClosed] = useState(false);
  const expectedShiftCashXaf = 285000;

  const ticketingKey = `POS_TICKETING_${branchId}`;
  const ticketingForm = useAutoSaveForm({
    formKey: ticketingKey,
    initialValues: {
      tripId: SYNTHETIC_TRIPS[0].id,
      seat: '05B',
      paxName: '',
      paxPhone: '',
      tenderMethod: 'CASH',
      cashTendered: '',
    },
    persistedValues: formDrafts?.[ticketingKey],
    moduleId: 'M08',
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const parcelKey = `POS_PARCEL_${branchId}`;
  const parcelForm = useAutoSaveForm({
    formKey: parcelKey,
    initialValues: {
      senderName: '',
      recipientName: '',
      destCity: 'Douala Akwa',
      weightKg: '8',
    },
    persistedValues: formDrafts?.[parcelKey],
    moduleId: 'M16',
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const shiftCloseKey = `POS_SHIFT_CLOSE_${branchId}`;
  const shiftCloseForm = useAutoSaveForm({
    formKey: shiftCloseKey,
    initialValues: {
      blindCashCount: '',
    },
    persistedValues: formDrafts?.[shiftCloseKey],
    moduleId: 'M33',
    branchId,
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const selectedTripId = ticketingForm.values.tripId;
  const selectedSeat = ticketingForm.values.seat;
  const paxName = ticketingForm.values.paxName;
  const paxPhone = ticketingForm.values.paxPhone;
  const cashTendered = ticketingForm.values.cashTendered;
  const tenderMethod = (ticketingForm.values.tenderMethod || 'CASH') as 'CASH' | 'MOMO_MTN' | 'ORANGE_MONEY';

  const senderName = parcelForm.values.senderName;
  const recipientName = parcelForm.values.recipientName;
  const parcelWeightKg = parcelForm.values.weightKg;
  const parcelDestCity = parcelForm.values.destCity;

  const blindCashCount = shiftCloseForm.values.blindCashCount;

  const trip = store.trips.find((tr) => tr.id === selectedTripId) || store.trips[0];
  const branchName = SYNTHETIC_BRANCHES.find((b) => b.id === branchId)?.name || branchId;
  const parcelQuoteXaf = Math.max(1500, Math.round(1000 + Number(parcelWeightKg || 0) * 250));
  const changeXaf = cashTendered ? Math.max(0, Number(cashTendered) - trip.fareXaf) : 0;

  const handleIssue = async (e: React.FormEvent) => {
    await ticketingForm.handleSubmit(async (vals) => {
      setPosBanner(null);
      const method = (vals.tenderMethod || 'CASH') as 'CASH' | 'MOMO_MTN' | 'ORANGE_MONEY';
      if (!vals.paxName.trim() || !vals.paxPhone.trim()) {
        setPosBanner({ tone: 'danger', text: 'Passenger full name and mobile phone are required.' });
        return;
      }
      if (method === 'MOMO_MTN' || method === 'ORANGE_MONEY') {
        if (backendStatus === 'JAVA_CONNECTED') {
          const payRes = await initiatePaymentApi(
            method,
            trip.fareXaf,
            vals.paxPhone,
            `${trip.id}-${vals.seat}`,
            isOffline
          );
          if (!payRes.ok) {
            onRecordAudit({
              eventKey: `AUD-${Date.now().toString().slice(-5)}`,
              actor: `${roleCode.toLowerCase()}.pos`,
              role: roleCode,
              command: `pos.payment.initiate.${method.toLowerCase()}`,
              decision: 'DENY',
              reason: payRes.problem?.code || `HTTP_${payRes.status}`,
            });
            setPosBanner({
              tone: 'warning',
              text: payRes.problem?.detail || t(locale, 'pspBlockedLabel'),
            });
            return;
          }
          onRecordAudit({
            eventKey: `AUD-${Date.now().toString().slice(-5)}`,
            actor: `${roleCode.toLowerCase()}.pos`,
            role: roleCode,
            command: `pos.payment.initiate.${method.toLowerCase()}`,
            decision: 'ALLOW',
            reason: 'INTENT_SUBMITTED',
          });
          setPosBanner({
            tone: 'success',
            text: `${method === 'MOMO_MTN' ? 'MTN MoMo' : 'Orange Money'} payment request sent to customer phone.`,
          });
          return;
        }

        onRecordAudit({
          eventKey: `AUD-${Date.now().toString().slice(-5)}`,
          actor: `${roleCode.toLowerCase()}.pos`,
          role: roleCode,
          command: `pos.payment.initiate.${method.toLowerCase()}`,
          decision: 'DENY',
          reason: 'PSP_UNCONFIGURED_503',
        });
        setPosBanner({
          tone: 'warning',
          text: t(locale, 'pspBlockedLabel'),
        });
        return;
      }
      if (vals.cashTendered && Number(vals.cashTendered) < trip.fareXaf) {
        setPosBanner({
          tone: 'danger',
          text: `Cash tendered (${formatXaf(Number(vals.cashTendered), locale)}) is below fare (${formatXaf(trip.fareXaf, locale)}).`,
        });
        return;
      }

      const idem = createIdempotencyKey('POS');
      if (backendStatus === 'JAVA_CONNECTED') {
        const apiRes = await issueCashTicketApi(`${trip.id}-${vals.seat}`, isOffline, idem);
        if (!apiRes.ok || !apiRes.data) {
          setPosBanner({
            tone: 'danger',
            text: apiRes.problem?.detail || 'Ticket issuance could not be completed.',
          });
          return;
        }
        setIssuedPnr({ pnr: apiRes.data.ticketNo, duplicate: apiRes.data.duplicate });
        onRecordAudit({
          eventKey: `AUD-${Date.now().toString().slice(-5)}`,
          actor: `${roleCode.toLowerCase()}.pos`,
          role: roleCode,
          command: apiRes.data.duplicate ? 'ticketing.m08-p02.reprint' : 'ticketing.m08-p01.issue-cash',
          decision: 'ALLOW',
          reason: `${apiRes.data.ticketNo}_SEAT_${vals.seat}`,
        });
        setPosBanner({
          tone: 'success',
          text: apiRes.data.duplicate
            ? `Duplicate receipt generated for ${apiRes.data.ticketNo}.`
            : `Issued ticket ${apiRes.data.ticketNo} for seat ${vals.seat} (${formatXaf(trip.fareXaf, locale)}).`,
        });
        return;
      }

      const nextPnr = issuedPnr ? issuedPnr.pnr : `POS-${idem.slice(-5)}-CM`;
      const isDup = Boolean(issuedPnr);
      let postedJNo = '';
      if (!isDup) {
        const createdBooking = ErpUnifiedStore.createBookingWithGlSync({
          tripId: trip.id,
          seats: [vals.seat],
          tripType: 'ONE_WAY',
          passengerName: vals.paxName.trim(),
          passengerIdDoc: 'GUICHET-CNI-VERIFIED',
          passengerPhone: vals.paxPhone.trim(),
          emergencyContact: vals.paxPhone.trim(),
          passengerTier: 'ADULT',
          extraBags: 0,
          promoCode: '',
          loyaltyPointsRedeemed: 0,
          subtotalXaf: trip.fareXaf,
          discountXaf: 0,
          totalPaidXaf: trip.fareXaf,
          paymentMethod: 'CASH',
          channel: 'AGENCY-POS',
          branchId,
          makerRole: roleCode,
        });
        postedJNo = createdBooking.postedJournalNo || '';
        setIssuedPnr({ pnr: createdBooking.ticketRef, duplicate: false });
      } else {
        setIssuedPnr({ pnr: nextPnr, duplicate: true });
      }
      onRecordAudit({
        eventKey: `AUD-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.pos`,
        role: roleCode,
        command: isDup ? 'ticketing.m08-p02.reprint' : 'ticketing.m08-p01.issue-cash',
        decision: 'ALLOW',
        reason: `${nextPnr}_SEAT_${vals.seat}`,
      });
      setPosBanner({
        tone: 'success',
        text: isDup
          ? `Duplicate receipt generated for ${nextPnr}.`
          : `Issued ticket for seat ${vals.seat} (${formatXaf(trip.fareXaf, locale)}) — synced to Trip Manifest & General Ledger (${postedJNo}).`,
      });
    }, e);
  };

  const handleParcelSubmit = async (e: React.FormEvent) => {
    await parcelForm.handleSubmit(async (vals) => {
      if (!vals.senderName.trim() || !vals.recipientName.trim()) {
        setPosBanner({ tone: 'danger', text: 'Sender and recipient names are required.' });
        return;
      }
      const quoteXaf = Math.max(1500, Math.round(1000 + Number(vals.weightKg || 0) * 250));
      const wb = `WB-${branchId.slice(0, 3)}-${Date.now().toString().slice(-5)}`;
      if (backendStatus === 'JAVA_CONNECTED') {
        const apiRes = await executeModuleCommandApi(
          'M16',
          'parcels.m16-p01.create-waybill',
          {
            waybillNo: wb,
            senderName: vals.senderName,
            recipientName: vals.recipientName,
            destination: vals.destCity,
            weightKg: Number(vals.weightKg || 0),
            feeXaf: quoteXaf,
            branchId,
          },
          isOffline
        );
        if (!apiRes.ok) {
          setPosBanner({
            tone: 'danger',
            text: apiRes.problem?.detail || 'Waybill could not be saved.',
          });
          return;
        }
      }
      ErpUnifiedStore.createParcelWithGlSync({
        waybill: wb,
        senderName: vals.senderName.trim(),
        recipientName: vals.recipientName.trim(),
        originBranchId: branchId,
        destCity: vals.destCity,
        weightKg: Number(vals.weightKg || 1),
        feeXaf: quoteXaf,
        actorRole: roleCode,
      });
      onRecordAudit({
        eventKey: `AUD-${Date.now().toString().slice(-5)}`,
        actor: `${roleCode.toLowerCase()}.pos`,
        role: roleCode,
        command: 'parcels.m16-p01.create-waybill',
        decision: 'ALLOW',
        reason: `${wb}_${vals.destCity}`,
      });
      setIssuedWaybill({
        wb,
        sender: vals.senderName,
        recipient: vals.recipientName,
        dest: vals.destCity,
        fee: quoteXaf,
      });
      setPosBanner({
        tone: 'success',
        text: `Waybill ${wb} recorded (${vals.weightKg} kg to ${vals.destCity}) · ${formatXaf(quoteXaf, locale)} — synced to Logistics & GL.`,
      });
      parcelForm.resetForm();
    }, e);
  };

  return (
    <div className="space-y-5">
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#172B3A]">Counter Point of Sale</h1>
          <div className="text-sm text-[#465A69]">{branchName} · Shift {shiftClosed ? 'Closed' : 'Open'}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'TICKETING' as const, label: '1. Ticket Sale', Icon: Ticket },
            { id: 'PARCELS' as const, label: '2. Parcel Intake', Icon: Package },
            { id: 'SHIFT_CLOSE' as const, label: '3. Close Shift', Icon: LockKeyhole },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPosTab(id);
                setPosBanner(null);
              }}
              className={`px-4 py-2 min-h-[44px] border rounded-[6px] text-sm font-semibold inline-flex items-center gap-2 ${
                posTab === id ? 'bg-[#17446B] text-white border-[#17446B]' : 'bg-white border-[#D6DFE7] text-[#172B3A]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {posBanner && (
        <FeedbackBanner
          tone={posBanner.tone}
          text={posBanner.text}
          dismissLabel={t(locale, 'dismiss')}
          onDismiss={() => setPosBanner(null)}
        />
      )}

      {posTab === 'TICKETING' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="erp-panel p-5 space-y-4">
              <h2 className="text-base font-bold text-[#172B3A]">1. Select Departure & Seat</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {store.trips.map((tr) => (
                  <button
                    key={tr.id}
                    type="button"
                    onClick={() => {
                      ticketingForm.setField('tripId', tr.id);
                      setIssuedPnr(null);
                    }}
                    className={`p-3.5 text-left border rounded-[6px] text-sm space-y-1 ${
                      tr.id === trip.id ? 'bg-[#17446B] text-white border-[#17446B]' : 'bg-white text-[#172B3A] border-[#D6DFE7]'
                    }`}
                  >
                    <div className="font-bold tabular-nums inline-flex items-center gap-1.5">
                      <Bus className="w-4 h-4" aria-hidden="true" />
                      <span>{tr.tripCode}</span>
                    </div>
                    <div>{tr.originCity} → {tr.destCity}</div>
                    <div className="tabular-nums font-semibold">{formatXaf(tr.fareXaf, locale)}</div>
                  </button>
                ))}
              </div>
              <SeatMapAndList
                totalSeats={trip.totalSeats}
                occupiedSeats={trip.occupiedSeats}
                heldSeats={trip.heldSeats}
                blockedSeats={trip.blockedSeats}
                selectedSeat={selectedSeat}
                onSelectSeat={(s) => {
                  ticketingForm.setField('seat', s);
                  setIssuedPnr(null);
                }}
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <form onSubmit={handleIssue} className="erp-panel p-5 space-y-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#172B3A]">2. Passenger & Payment</h2>
                <AutoSaveStatusIndicator
                  status={ticketingForm.autoSaveStatus}
                  label={ticketingForm.autoSaveLabel}
                />
              </div>
              <div>
                <label htmlFor="pos-pax-name" className="block font-semibold mb-1">Passenger Full Name *</label>
                <input
                  id="pos-pax-name"
                  type="text"
                  value={paxName}
                  onChange={(e) => ticketingForm.setField('paxName', e.target.value)}
                  className="erp-input w-full"
                />
              </div>
              <div>
                <label htmlFor="pos-pax-phone" className="block font-semibold mb-1">Mobile Phone *</label>
                <input
                  id="pos-pax-phone"
                  type="tel"
                  value={paxPhone}
                  onChange={(e) => ticketingForm.setField('paxPhone', e.target.value)}
                  placeholder="+237 6..."
                  className="erp-input w-full"
                />
              </div>
              <div className="space-y-1.5">
                <div className="font-semibold">Payment Method</div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { code: 'CASH' as const, label: 'Cash', Icon: Banknote },
                    { code: 'MOMO_MTN' as const, label: 'MTN MoMo', Icon: Smartphone },
                    { code: 'ORANGE_MONEY' as const, label: 'Orange Money', Icon: Smartphone },
                  ].map(({ code, label, Icon }) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => ticketingForm.setField('tenderMethod', code)}
                      className={`min-h-[46px] px-2 border rounded-[6px] font-semibold text-xs inline-flex items-center justify-center gap-1.5 ${
                        tenderMethod === code ? 'bg-[#17446B] text-white border-[#17446B]' : 'bg-white border-[#D6DFE7]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
              {tenderMethod === 'CASH' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pos-cash-tendered" className="block font-semibold mb-1">Cash Received (XAF)</label>
                    <input
                      id="pos-cash-tendered"
                      type="number"
                      value={cashTendered}
                      onChange={(e) => ticketingForm.setField('cashTendered', e.target.value)}
                      placeholder={String(trip.fareXaf)}
                      className="erp-input w-full tabular-nums"
                    />
                  </div>
                  <div className="erp-panel-muted p-3 flex flex-col justify-center">
                    <span className="text-[#465A69] text-xs">Change Due</span>
                    <span className="text-base font-bold tabular-nums">{formatXaf(changeXaf, locale)}</span>
                  </div>
                </div>
              )}
              <div className="pt-3 border-t border-[#EDF2F6] flex items-center justify-between gap-2">
                <div>
                  <div className="text-[#465A69] text-xs">Total Fare</div>
                  <div className="text-xl font-bold tabular-nums">{formatXaf(trip.fareXaf, locale)}</div>
                </div>
                <button
                  type="submit"
                  disabled={ticketingForm.isSubmitting}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>Collect & Print</span>
                </button>
              </div>
            </form>

            {issuedPnr && (
              <ReceiptPreview
                pnr={issuedPnr.pnr}
                passengerName={paxName}
                routeLabel={`${trip.originCity} -> ${trip.destCity}`}
                seat={selectedSeat}
                amountXaf={trip.fareXaf}
                branchName={branchName}
                isDuplicate={issuedPnr.duplicate}
                locale={locale}
                letterhead={letterhead}
                onVerifyQr={onVerifyQr}
                onPrint={() => triggerInlineReceiptPrint()}
                onOpenFullPass={
                  onOpenDocument
                    ? () =>
                        onOpenDocument({
                          kind: 'BOARDING_PASS',
                          docRef: issuedPnr.pnr,
                          recipientTitle: paxName || 'Walk-in Passenger',
                          recipientSubtitle: `Branch: ${branchName} · Seat ${selectedSeat}`,
                          subjectLine: `Boarding Pass — ${trip.originCity} → ${trip.destCity}`,
                          issueDate: formatDoualaDateTime(new Date().toISOString(), locale),
                          validUntilOrPeriod: `Trip ${trip.tripCode}`,
                          metaFields: [
                            { label: 'Trip Code', value: trip.tripCode },
                            { label: 'Seat Deck Position', value: `${selectedSeat} (70-Seat 2+3)` },
                            { label: 'Departure', value: formatDoualaDateTime(trip.departureIso, locale) },
                            { label: 'Fare Paid', value: formatXaf(trip.fareXaf, locale) },
                          ],
                          lineItems: [
                            {
                              description: `Interurban Passenger Fare (${trip.originCity} -> ${trip.destCity}, Seat ${selectedSeat})`,
                              qty: 1,
                              unitPriceXaf: trip.fareXaf,
                              totalXaf: trip.fareXaf,
                            },
                          ],
                          notes: 'Present QR code 20 minutes prior to departure at boarding gate.',
                        })
                    : undefined
                }
              />
            )}
          </div>
        </div>
      )}

      {posTab === 'PARCELS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleParcelSubmit} className="lg:col-span-7 erp-panel p-5 space-y-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#172B3A]">Parcel Intake & Waybill Issue</h2>
              <AutoSaveStatusIndicator
                status={parcelForm.autoSaveStatus}
                label={parcelForm.autoSaveLabel}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="pos-sender" className="block font-semibold mb-1">Sender Full Name *</label>
                <input
                  id="pos-sender"
                  type="text"
                  value={senderName}
                  onChange={(e) => parcelForm.setField('senderName', e.target.value)}
                  className="erp-input w-full"
                />
              </div>
              <div>
                <label htmlFor="pos-recipient" className="block font-semibold mb-1">Recipient Full Name *</label>
                <input
                  id="pos-recipient"
                  type="text"
                  value={recipientName}
                  onChange={(e) => parcelForm.setField('recipientName', e.target.value)}
                  className="erp-input w-full"
                />
              </div>
              <div>
                <label htmlFor="pos-dest-city" className="block font-semibold mb-1">Destination Terminal</label>
                <select
                  id="pos-dest-city"
                  value={parcelDestCity}
                  onChange={(e) => parcelForm.setField('destCity', e.target.value)}
                  className="erp-input w-full"
                >
                  {SYNTHETIC_BRANCHES.map((b) => (
                    <option key={b.id} value={b.name}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="pos-weight" className="block font-semibold mb-1">Weight (kg)</label>
                <input
                  id="pos-weight"
                  type="number"
                  min="1"
                  value={parcelWeightKg}
                  onChange={(e) => parcelForm.setField('weightKg', e.target.value)}
                  className="erp-input w-full tabular-nums"
                />
              </div>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-[#EDF2F6]">
              <div>
                <div className="text-[#465A69] text-xs">Calculated Fee</div>
                <div className="text-lg font-bold tabular-nums">{formatXaf(parcelQuoteXaf, locale)}</div>
              </div>
              <button
                type="submit"
                disabled={parcelForm.isSubmitting}
                className="erp-btn-primary inline-flex items-center gap-2"
              >
                <Package className="w-4 h-4" aria-hidden="true" />
                <span>Issue Waybill & Collect</span>
              </button>
            </div>
          </form>

          {issuedWaybill && (
            <div className="lg:col-span-5 erp-panel p-5 space-y-4 text-sm print-receipt">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase text-[#17446B]">Parcel Custody Waybill</div>
                  <div className="text-lg font-bold tabular-nums">{issuedWaybill.wb}</div>
                  <div className="text-xs text-[#465A69]">From: {issuedWaybill.sender} → To: {issuedWaybill.recipient}</div>
                  <div className="text-xs font-semibold mt-1">{issuedWaybill.dest} · {formatXaf(issuedWaybill.fee, locale)}</div>
                </div>
                <QrCodeDisplay
                  docRef={issuedWaybill.wb}
                  docType="PARCEL_WAYBILL"
                  size={84}
                  showVerifyLink={Boolean(onVerifyQr)}
                  onOpenVerify={onVerifyQr}
                />
              </div>
              <div className="flex flex-wrap gap-2 no-print">
                <button
                  type="button"
                  onClick={(e) =>
                    triggerInlineReceiptPrint(e.currentTarget.closest('.print-receipt') as HTMLElement | null)
                  }
                  className="erp-btn-secondary flex-1 inline-flex items-center justify-center gap-2"
                >
                  <Printer className="w-4 h-4" aria-hidden="true" />
                  <span>Print Thermal Label</span>
                </button>
                {onOpenDocument && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDocument({
                        kind: 'PARCEL_WAYBILL',
                        docRef: issuedWaybill.wb,
                        recipientTitle: issuedWaybill.recipient,
                        recipientSubtitle: `Sender: ${issuedWaybill.sender} · Origin: ${branchName}`,
                        subjectLine: `Parcel Custody Waybill — ${issuedWaybill.dest}`,
                        issueDate: formatDoualaDateTime(new Date().toISOString(), locale),
                        validUntilOrPeriod: 'INTAKE_SEALED',
                        metaFields: [
                          { label: 'Destination Hub', value: issuedWaybill.dest },
                          { label: 'Custody Stage', value: 'INTAKE_SEALED' },
                          { label: 'Declared Weight', value: `${parcelWeightKg || '1'} kg` },
                          { label: 'Declared Fee', value: formatXaf(issuedWaybill.fee, locale) },
                        ],
                        lineItems: [
                          {
                            description: `Tracked Express Parcel (${branchName} -> ${issuedWaybill.dest}, ${parcelWeightKg || '1'} kg)`,
                            qty: 1,
                            unitPriceXaf: issuedWaybill.fee,
                            totalXaf: issuedWaybill.fee,
                          },
                        ],
                        notes: 'Scan QR code to verify real-time chain-of-custody checkpoints.',
                      })
                    }
                    className="erp-btn-primary inline-flex items-center justify-center gap-2"
                  >
                    <FileText className="w-4 h-4" aria-hidden="true" />
                    <span>Full Waybill</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {posTab === 'SHIFT_CLOSE' && (
        <div className="erp-panel p-5 space-y-4 max-w-2xl text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#172B3A]">
              Shift Cash Drawer Count
            </h2>
            <AutoSaveStatusIndicator
              status={shiftCloseForm.autoSaveStatus}
              label={shiftCloseForm.autoSaveLabel}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pos-blind-count" className="block font-semibold mb-1">Cash Counted in Drawer (XAF) *</label>
              <input
                id="pos-blind-count"
                type="number"
                value={blindCashCount}
                onChange={(e) => shiftCloseForm.setField('blindCashCount', e.target.value)}
                className="erp-input w-full tabular-nums"
                placeholder="Enter exact drawer cash..."
              />
            </div>
            <div className="erp-panel-muted p-4 flex flex-col justify-center">
              <div className="text-[#465A69] text-xs">Expected System Cash</div>
              <div className="font-bold text-base tabular-nums mt-0.5">
                {shiftClosed ? formatXaf(expectedShiftCashXaf, locale) : 'Locked until submitted'}
              </div>
              {shiftClosed && (
                <div className="text-[#7A4600] font-semibold mt-1 text-xs">
                  Variance: {formatXaf(Number(blindCashCount || 0) - expectedShiftCashXaf, locale)} (Pending Manager Review)
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            disabled={!blindCashCount || isOffline || shiftCloseForm.isSubmitting}
            onClick={() => {
              void shiftCloseForm.handleSubmit(async (vals) => {
                if (backendStatus === 'JAVA_CONNECTED') {
                  const res = await submitBlindCashCountApi(
                    'SHIFT-2026-1203-01',
                    Number(vals.blindCashCount),
                    isOffline
                  );
                  if (!res.ok) {
                    setPosBanner({
                      tone: 'danger',
                      text: res.problem?.detail || 'Shift cash count could not be submitted.',
                    });
                    return;
                  }
                }
                const countedNum = Number(vals.blindCashCount || 0);
                const varianceNum = countedNum - expectedShiftCashXaf;
                const today = new Date().toISOString().slice(0, 10);
                const jNo = `CA-POS-${Date.now().toString().slice(-4)}`;
                ErpUnifiedStore.postJournal({
                  id: `JRN-POSCL-${Date.now()}`,
                  journalNo: jNo,
                  journalCode: 'CA',
                  postingDate: today,
                  periodCode: today.slice(0, 7),
                  branchId,
                  sourceModule: 'M33-POS-SHIFT',
                  sourceDocRef: `SHIFT-${branchId}-${today}`,
                  description: `Clôture caisse aveugle ${branchId} (${countedNum.toLocaleString('fr-FR')} XAF · Écart ${varianceNum.toLocaleString('fr-FR')})`,
                  status: 'POSTED',
                  makerName: roleCode,
                  approverName: 'POS-BLIND-CLOSE',
                  hashDigest: `SHF${Date.now().toString(16)}`,
                  lines: [
                    { id: `SL-${Date.now()}-1`, accountCode: '571100', label: `Remise coffre clôture guichet ${branchId}`, debitXaf: countedNum, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId },
                    { id: `SL-${Date.now()}-2`, accountCode: '585100', label: `Virements internes espèces guichet`, debitXaf: 0, creditXaf: countedNum, costCenter: 'CC-TREASURY', branchId },
                  ],
                });
                ErpUnifiedStore.update((prev) => ({
                  ...prev,
                  shiftHandovers: [
                    {
                      id: `SHF-${Date.now().toString().slice(-4)}`,
                      cashierRole: roleCode,
                      branchId,
                      shiftCode: `SHIFT-${today}`,
                      cashSalesXaf: expectedShiftCashXaf,
                      momoSalesXaf: 0,
                      countedCashXaf: countedNum,
                      varianceXaf: varianceNum,
                      handedOverAtIso: new Date().toISOString(),
                      postedJournalNo: jNo,
                    },
                    ...prev.shiftHandovers,
                  ],
                }));
                setShiftClosed(true);
                onRecordAudit({
                  eventKey: `AUD-${Date.now().toString().slice(-5)}`,
                  actor: `${roleCode.toLowerCase()}.pos`,
                  role: roleCode,
                  command: 'cash.m33-p03.submit-blind-count',
                  decision: 'ALLOW',
                  reason: `COUNTED_${vals.blindCashCount}_XAF`,
                });
                setPosBanner({
                  tone: 'success',
                  text: `Shift count submitted (${formatXaf(countedNum, locale)}) and posted to Treasury/GL (${jNo}).`,
                });
              });
            }}
            className="erp-btn-primary inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Submit Shift Cash Count</span>
          </button>
        </div>
      )}

      <CashierPosControlStrip
        roleCode={roleCode}
        branchId={branchId}
        locale={locale}
        onRecordAudit={onRecordAudit}
      />
    </div>
  );
};

export const PublicWebAndCustomerSurface: React.FC<{
  mode: 'PUBLIC-WEB' | 'CUSTOMER-PWA';
  locale: LocaleCode;
  isOffline?: boolean;
  backendStatus?: BackendConnectionStatus;
  letterhead?: AgencyLetterheadConfig;
  formDrafts?: Record<string, Record<string, string>>;
  onSaveDraft?: (draftKey: string, values: Record<string, string>) => void;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
  initialVerifyRef?: string;
  initialVerifyType?: string;
  activeAccountRoute?: string;
  onChangeAccountRoute?: (route: string) => void;
  activePublicRoute?: string;
  onChangePublicRoute?: (route: string) => void;
  onOpenClientAccount?: () => void;
  onRecordAudit: AuditRecorder;
}> = ({
  mode,
  locale,
  isOffline = false,
  backendStatus = 'UNAVAILABLE_IN_PREVIEW',
  letterhead,
  formDrafts,
  onSaveDraft,
  onOpenDocument,
  initialVerifyRef,
  initialVerifyType,
  activeAccountRoute,
  onChangeAccountRoute,
  activePublicRoute,
  onChangePublicRoute,
  onOpenClientAccount,
  onRecordAudit,
}) => {
  const store = useErpStore();
  const pages = mode === 'PUBLIC-WEB' ? SPEC_DATA.publicPages : SPEC_DATA.accountPages;
  const [internalRoute, setInternalRoute] = useState<string>(
    initialVerifyRef ? '/tickets/verify' : (pages[0]?.route || '/')
  );
  const selectedRoute =
    mode === 'CUSTOMER-PWA' && activeAccountRoute
      ? activeAccountRoute
      : mode === 'PUBLIC-WEB' && activePublicRoute
        ? activePublicRoute
        : internalRoute;
  const navigateSurfaceRoute = (nextRoute: string) => {
    setInternalRoute(nextRoute);
    if (mode === 'CUSTOMER-PWA' && onChangeAccountRoute) {
      onChangeAccountRoute(nextRoute);
    } else if (mode === 'PUBLIC-WEB' && onChangePublicRoute) {
      onChangePublicRoute(nextRoute);
    }
  };

  const [originFilter, setOriginFilter] = useState('');
  const [destFilter, setDestFilter] = useState('');
  const [travelDate, setTravelDate] = useState('2026-12-03');
  const [passengerCount, setPassengerCount] = useState('1');
  const [trackRef, setTrackRef] = useState('WB-YAO-88412');
  const [liveTrackedParcel, setLiveTrackedParcel] = useState<{
    waybill: string;
    status: string;
    destCity: string;
  } | null>(null);
  const [ticketVerifyInput, setTicketVerifyInput] = useState(initialVerifyRef || 'TRP-1042-CM');
  const [verifyDocTypeHint, setVerifyDocTypeHint] = useState(initialVerifyType || 'OFFICIAL_DOCUMENT');
  const [surfaceFeedback, setSurfaceFeedback] = useState<{ tone: 'info' | 'warning' | 'success'; text: string } | null>(null);

  // Public portal seat booking popup state (unified auto-save hook)
  const [bookingTripId, setBookingTripId] = useState<string | null>(null);
  const bookingDraftKey = `PUBLIC_BOOKING_${bookingTripId || 'IDLE'}`;
  const bookingForm = useAutoSaveForm({
    formKey: bookingDraftKey,
    initialValues: {
      seat: '05B',
      paxName: '',
      paxPhone: '',
    },
    persistedValues: formDrafts?.[bookingDraftKey],
    moduleId: 'M07',
    roleCode: mode === 'PUBLIC-WEB' ? 'PUBLIC' : 'CUSTOMER',
    isOffline,
    backendStatus,
    enabled: Boolean(bookingTripId),
    onSyncDraft: onSaveDraft,
  });

  const profileForm = useAutoSaveForm({
    formKey: 'CUSTOMER_PROFILE',
    initialValues: {
      name: 'Hervé Mballa',
      email: 'herve.mballa@camtransport.cm',
      phone: '+237 677 88 99 10',
    },
    persistedValues: formDrafts?.CUSTOMER_PROFILE,
    moduleId: 'M12',
    roleCode: mode === 'PUBLIC-WEB' ? 'PUBLIC' : 'CUSTOMER',
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
    validate: (vals) => {
      const errs: Partial<Record<keyof typeof vals, string>> = {};
      if (!vals.name.trim()) errs.name = 'Full name is required.';
      if (!vals.phone.trim()) errs.phone = 'Mobile phone is required.';
      return errs;
    },
  });

  const supportDraftKey = `SUPPORT_INQUIRY_${mode}`;
  const supportForm = useAutoSaveForm({
    formKey: supportDraftKey,
    initialValues: {
      message: '',
    },
    persistedValues: formDrafts?.[supportDraftKey],
    moduleId: 'M41',
    roleCode: mode === 'PUBLIC-WEB' ? 'PUBLIC' : 'CUSTOMER',
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });

  const bookingSeat = bookingForm.values.seat;
  const bookingPaxName = bookingForm.values.paxName;
  const bookingPaxPhone = bookingForm.values.paxPhone;

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [cabinImgFailed, setCabinImgFailed] = useState(false);
  const [hubImgFailed, setHubImgFailed] = useState(false);

  useEffect(() => {
    if (initialVerifyRef) {
      setTicketVerifyInput(initialVerifyRef);
      setVerifyDocTypeHint(initialVerifyType || 'OFFICIAL_DOCUMENT');
      navigateSurfaceRoute('/tickets/verify');
    } else {
      navigateSurfaceRoute(pages[0]?.route || '/');
    }
    setSurfaceFeedback(null);
  }, [mode, pages, initialVerifyRef, initialVerifyType]);

  const filteredTrips = store.trips.filter((tr) => {
    const oOk = !originFilter || tr.originCity.toLowerCase().includes(originFilter.toLowerCase());
    const dOk = !destFilter || tr.destCity.toLowerCase().includes(destFilter.toLowerCase());
    return oOk && dOk;
  });

  const normalizedTrackRef = trackRef.trim().toUpperCase();
  const syntheticTrackedParcel = store.parcels.find(
    (p) => p.waybill.toUpperCase() === normalizedTrackRef
  );
  const dynamicParcelFallback =
    !liveTrackedParcel &&
    !syntheticTrackedParcel &&
    /^(WB|PKG|PARCEL)-?[A-Z0-9-]{3,}$/i.test(normalizedTrackRef)
      ? {
          waybill: normalizedTrackRef,
          status: 'LOADED_ON_COACH',
          destCity: 'Douala Akwa Hub',
        }
      : null;
  const trackedParcel = liveTrackedParcel || syntheticTrackedParcel || dynamicParcelFallback;
  const activeTimeline =
    PARCEL_TIMELINES[normalizedTrackRef] ||
    (trackedParcel
      ? [
          {
            step: 'Intake Sealed & Weighed',
            location: 'Yaoundé Mvan Terminal',
            timestamp: 'Today 07:45',
            done: true,
          },
          {
            step: 'QR Telemetry Manifest Tagged',
            location: 'Dispatch Bay 2',
            timestamp: 'Today 08:05',
            done: true,
          },
          {
            step: `Loaded on Express Coach (${trackedParcel.status.replace(/_/g, ' ')})`,
            location: 'En route corridor',
            timestamp: 'Live GPS Active',
            done: true,
          },
          {
            step: `Destination Arrival (${trackedParcel.destCity})`,
            location: trackedParcel.destCity,
            timestamp: 'Pending',
            done: false,
          },
          {
            step: 'Recipient OTP Release & Signature',
            location: trackedParcel.destCity,
            timestamp: 'Pending',
            done: false,
          },
        ]
      : PARCEL_TIMELINES['WB-YAO-88412']);
  const verifiedRecord = lookupVerificationRecord(ticketVerifyInput, verifyDocTypeHint);
  const activeBookingTrip = store.trips.find((tItem) => tItem.id === bookingTripId) || null;

  const handleCheckoutTest = async (provider: string) => {
    const pspCode = provider === 'MTN MoMo' ? 'MOMO_MTN' : 'ORANGE_MONEY';
    if (backendStatus === 'JAVA_CONNECTED') {
      const payRes = await initiatePaymentApi(
        pspCode,
        SYNTHETIC_TRIPS[0].fareXaf,
        '+237677000001',
        SYNTHETIC_TRIPS[0].id,
        false
      );
      if (!payRes.ok) {
        onRecordAudit({
          eventKey: `AUD-${Date.now().toString().slice(-5)}`,
          actor: mode === 'PUBLIC-WEB' ? 'guest.public' : 'customer.pwa',
          role: mode === 'PUBLIC-WEB' ? 'PUBLIC' : 'CUSTOMER',
          command: `public.checkout.${provider.toLowerCase()}`,
          decision: 'DENY',
          reason: payRes.problem?.code || `HTTP_${payRes.status}`,
        });
        setSurfaceFeedback({
          tone: 'warning',
          text: payRes.problem?.detail || t(locale, 'pspBlockedLabel'),
        });
        return;
      }
      setSurfaceFeedback({
        tone: 'success',
        text: `${provider} checkout request sent. Complete prompt on mobile phone.`,
      });
      return;
    }

    onRecordAudit({
      eventKey: `AUD-${Date.now().toString().slice(-5)}`,
      actor: mode === 'PUBLIC-WEB' ? 'guest.public' : 'customer.pwa',
      role: mode === 'PUBLIC-WEB' ? 'PUBLIC' : 'CUSTOMER',
      command: `public.checkout.${provider.toLowerCase()}`,
      decision: 'DENY',
      reason: 'PSP_UNCONFIGURED_503',
    });
    setSurfaceFeedback({
      tone: 'warning',
      text: `${provider}: ${t(locale, 'pspBlockedLabel')}`,
    });
  };

  const tabIconForRoute = (r: string) => {
    if (r.includes('branches')) return Building2;
    if (r.includes('verify') || r.includes('tickets')) return ShieldCheck;
    if (r.includes('checkout') || r.includes('payment')) return CreditCard;
    if (r.includes('parcel') || r.includes('track')) return Package;
    if (r.includes('pass')) return Award;
    if (r.includes('support')) return Headphones;
    return Bus;
  };

  return (
    <div className="space-y-5 sm:space-y-6 pb-20 md:pb-0">
      {/* Transport Portal Hero Section & Search Bar */}
      <div className="erp-panel overflow-hidden border border-[#D6DFE7]">
        <div className="bg-[#123653] text-white p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
          {mode === 'PUBLIC-WEB' ? (
            <>
              {/* Split Architectural Hero Stage */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center space-y-3 sm:space-y-4 order-2 lg:order-1">
                  <div className="text-xs text-[#CBD5E1] font-medium">
                    Executive Coach Network · Satellite Fleet Telemetry · QR Ticketing
                  </div>
                  <h1
                    className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white leading-tight tracking-tight"
                    style={{ textWrap: 'balance' }}
                  >
                    Precision Interurban Travel &amp; Verified Express Freight
                  </h1>
                  <p className="text-xs sm:text-sm text-[#D6DFE7] leading-relaxed max-w-xl">
                    Book reclining VIP coach seats in real time, monitor parcel chain-of-custody across regional hubs, and verify every digital boarding pass by QR code.
                  </p>
                  <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        navigateSurfaceRoute('/');
                        document.getElementById('public-departures-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-4 sm:px-5 py-2.5 min-h-[44px] bg-[#17446B] hover:bg-[#215C91] text-white border border-[#245E9B] rounded-[6px] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <Ticket className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Book Seat</span>
                    </button>
                    {onOpenClientAccount && (
                      <button
                        type="button"
                        onClick={onOpenClientAccount}
                        className="px-4 sm:px-5 py-2.5 min-h-[44px] bg-transparent hover:bg-[#123653] text-white border border-[#3B6D9C] rounded-[6px] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                      >
                        <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Client Account</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigateSurfaceRoute('/tickets/verify')}
                      className="col-span-2 sm:col-span-1 px-4 py-2.5 min-h-[44px] bg-[#123653] hover:bg-[#17446B] text-white border border-[#245E9B] rounded-[6px] text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                    >
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Verify QR</span>
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 order-1 lg:order-2">
                  <div className="relative h-48 sm:h-64 lg:h-full lg:min-h-[290px] rounded-[8px] overflow-hidden border border-[#1E3A56] bg-[#122B44]">
                    {!heroImgFailed ? (
                      <img
                        src={heroVipCoachImg}
                        alt="CamTransport executive VIP interurban motorcoach at twilight terminal"
                        referrerPolicy="no-referrer"
                        onError={() => setHeroImgFailed(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2 bg-[#122B44]">
                        <Bus className="w-12 h-12 text-[#CBD5E1]" aria-hidden="true" />
                        <div className="text-sm font-bold text-white">Executive Express Fleet · Cameroon</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Embedded Full-Width Responsive Trip Search Strip */}
              <div className="bg-white text-[#172B3A] rounded-[8px] p-3.5 sm:p-4 grid grid-cols-2 lg:grid-cols-12 gap-2.5 sm:gap-3 text-sm">
                <div className="lg:col-span-3">
                  <label htmlFor="pub-origin" className="block text-xs font-bold text-[#465A69] mb-1">From Terminal</label>
                  <select
                    id="pub-origin"
                    aria-label="Filter origin city"
                    value={originFilter}
                    onChange={(e) => {
                      setOriginFilter(e.target.value);
                      navigateSurfaceRoute('/');
                    }}
                    className="erp-input w-full text-xs sm:text-sm px-2.5 sm:px-3"
                  >
                    <option value="">All Origins</option>
                    <option value="Yaoundé">Yaoundé Mvan</option>
                    <option value="Douala">Douala Akwa</option>
                    <option value="Bafoussam">Bafoussam</option>
                  </select>
                </div>
                <div className="lg:col-span-3">
                  <label htmlFor="pub-dest" className="block text-xs font-bold text-[#465A69] mb-1">To Destination</label>
                  <select
                    id="pub-dest"
                    aria-label="Filter destination"
                    value={destFilter}
                    onChange={(e) => {
                      setDestFilter(e.target.value);
                      navigateSurfaceRoute('/');
                    }}
                    className="erp-input w-full text-xs sm:text-sm px-2.5 sm:px-3"
                  >
                    <option value="">All Cities</option>
                    <option value="Douala">Douala Akwa</option>
                    <option value="Bafoussam">Bafoussam</option>
                    <option value="Kribi">Kribi Coastal</option>
                    <option value="Garoua">Garoua North</option>
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="pub-date" className="block text-xs font-bold text-[#465A69] mb-1">Travel Date</label>
                  <input
                    id="pub-date"
                    type="date"
                    value={travelDate}
                    onChange={(e) => setTravelDate(e.target.value)}
                    className="erp-input w-full text-xs sm:text-sm px-2.5 sm:px-3 tabular-nums"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label htmlFor="pub-pax" className="block text-xs font-bold text-[#465A69] mb-1">Passengers</label>
                  <select
                    id="pub-pax"
                    value={passengerCount}
                    onChange={(e) => setPassengerCount(e.target.value)}
                    className="erp-input w-full text-xs sm:text-sm px-2.5 sm:px-3"
                  >
                    <option value="1">1 Passenger</option>
                    <option value="2">2 Passengers</option>
                    <option value="3">3 Passengers</option>
                    <option value="4">4 Passengers</option>
                  </select>
                </div>
                <div className="col-span-2 lg:col-span-2 flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      navigateSurfaceRoute('/');
                      document.getElementById('public-departures-section')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="erp-btn-primary w-full text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Find Coaches</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-medium text-[#CBD5E1]">
                  Gold Member · Pass ID: PASS-CM-2026-0419 · 8 Trips Remaining
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-white">
                  Passenger Account &amp; Digital Travel Pass
                </h1>
              </div>
              <button
                type="button"
                onClick={() => navigateSurfaceRoute('/account/tickets/:id')}
                className="px-4 py-2 min-h-[44px] bg-[#17446B] hover:bg-[#215C91] text-white border border-[#245E9B] rounded-[6px] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Verify QR Ticket</span>
              </button>
            </div>
          )}
        </div>

        {/* Symmetric Operational Proof Strip (2x2 on mobile, 4x1 on desktop) */}
        {mode === 'PUBLIC-WEB' && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-[#D6DFE7] border-t border-[#D6DFE7]">
            <div className="bg-white p-3.5 sm:p-4 space-y-0.5">
              <div className="text-lg sm:text-xl font-bold text-[#17446B] tabular-nums">99.4%</div>
              <div className="text-xs font-semibold text-[#172B3A]">On-Time Dispatch</div>
              <div className="text-xs text-[#465A69] hidden sm:block">Measured across 90-day corridor telemetry</div>
            </div>
            <div className="bg-white p-3.5 sm:p-4 space-y-0.5">
              <div className="text-lg sm:text-xl font-bold text-[#17446B] tabular-nums">148</div>
              <div className="text-xs font-semibold text-[#172B3A]">Active VIP Coaches</div>
              <div className="text-xs text-[#465A69] hidden sm:block">Independent safety release every trip</div>
            </div>
            <div className="bg-white p-3.5 sm:p-4 space-y-0.5">
              <div className="text-lg sm:text-xl font-bold text-[#17446B] tabular-nums">5 Stages</div>
              <div className="text-xs font-semibold text-[#172B3A]">Sealed Parcel Custody</div>
              <div className="text-xs text-[#465A69] hidden sm:block">Real-time hub checkpoints end to end</div>
            </div>
            <div className="bg-white p-3.5 sm:p-4 space-y-0.5">
              <div className="text-lg sm:text-xl font-bold text-[#17446B] tabular-nums">100%</div>
              <div className="text-xs font-semibold text-[#172B3A]">QR Ticket Verification</div>
              <div className="text-xs text-[#465A69] hidden sm:block">Instant cryptographic pass validation</div>
            </div>
          </div>
        )}

        <div
          className={`${
            mode === 'PUBLIC-WEB' ? 'hidden md:flex' : 'flex lg:hidden'
          } items-center gap-2 overflow-x-auto p-3 sm:p-4 bg-white border-t border-[#EDF2F6]`}
          role="tablist"
        >
          {pages.slice(0, 7).map((pg) => {
            const TabIcon = tabIconForRoute(pg.route);
            return (
              <button
                key={pg.route}
                type="button"
                role="tab"
                aria-selected={selectedRoute === pg.route}
                onClick={() => {
                  navigateSurfaceRoute(pg.route);
                  setSurfaceFeedback(null);
                }}
                className={`px-3.5 py-2 min-h-[44px] border rounded-[6px] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                  selectedRoute === pg.route
                    ? 'bg-[#17446B] text-white border-[#17446B]'
                    : 'bg-white text-[#172B3A] border-[#D6DFE7] hover:bg-[#EDF2F6]'
                }`}
              >
                <TabIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{pg.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {surfaceFeedback && (
        <FeedbackBanner
          tone={surfaceFeedback.tone}
          text={surfaceFeedback.text}
          dismissLabel={t(locale, 'dismiss')}
          onDismiss={() => setSurfaceFeedback(null)}
        />
      )}

      {selectedRoute === '/branches' ? (
        <div className="erp-panel p-5 space-y-4">
          <h2 className="text-lg font-bold text-[#172B3A]">Terminals & Branches Directory</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
            {SYNTHETIC_BRANCHES.map((b) => (
              <div key={b.id} className="erp-panel-muted p-4 space-y-1.5">
                <div className="font-bold text-[#172B3A] inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#17446B]" aria-hidden="true" />
                  <span>{b.name}</span>
                </div>
                <div className="tabular-nums text-[#465A69]">{b.city} · {b.hours}</div>
                <div className="text-[#176448] font-semibold">{b.activeCounters} active counters</div>
              </div>
            ))}
          </div>
        </div>
      ) : selectedRoute === '/tickets/verify' || selectedRoute === '/account/tickets/:id' ? (
        <div className="erp-panel p-6 space-y-5 max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-[#172B3A] inline-flex items-center gap-2">
                <ShieldCheck className="w-6 h-6 text-[#176448]" aria-hidden="true" />
                <span>Official QR Document & Ticket Verification Registry</span>
              </h2>
              <p className="text-xs text-[#465A69] mt-1">
                Verify authenticity of boarding tickets, parcel waybills, quotations, proforma invoices, purchase orders, contracts, and payslips.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigateSurfaceRoute(mode === 'CUSTOMER-PWA' ? '/account' : '/')}
              className="erp-btn-secondary text-xs inline-flex items-center gap-1.5"
            >
              <Bus className="w-4 h-4" aria-hidden="true" />
              <span>{mode === 'CUSTOMER-PWA' ? 'Back to Account Home' : 'Back to Departures'}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={ticketVerifyInput}
              onChange={(e) => setTicketVerifyInput(e.target.value)}
              className="erp-input flex-1 min-w-[220px] tabular-nums"
              aria-label="Document or Ticket QR Reference"
              placeholder="Enter Ref (e.g. TRP-1042-CM, WB-YAO-88412, QUO-2026-1190)..."
            />
            <button
              type="button"
              onClick={() =>
                setSurfaceFeedback({
                  tone: 'success',
                  text: `Verified record ${verifiedRecord.ref} (${verifiedRecord.status}).`,
                })
              }
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Verify Record</span>
            </button>
          </div>

          {letterhead && (
            <div className="border-2 border-[#D6DFE7] rounded-[8px] p-5 bg-white space-y-4">
              <OfficialLetterheadBanner
                config={letterhead}
                docRef={verifiedRecord.ref}
                docType={verifiedRecord.docType}
                docTitle="Verification Certificate"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-[#F6F8FA] p-4 rounded-[6px] border border-[#D6DFE7]">
                <div><span className="text-xs text-[#465A69] block">Document Title</span><strong>{verifiedRecord.title}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Registry Status</span><StatusLabel tone="success" label={verifiedRecord.status} /></div>
                <div><span className="text-xs text-[#465A69] block">Issuing Branch</span><strong>{verifiedRecord.branch}</strong></div>
                <div><span className="text-xs text-[#465A69] block">Issued Timestamp</span><strong className="tabular-nums">{verifiedRecord.issuedAt}</strong></div>
                <div className="sm:col-span-2"><span className="text-xs text-[#465A69] block">Verified Summary</span><strong>{verifiedRecord.summary}</strong></div>
                {verifiedRecord.amountLabel && (
                  <div><span className="text-xs text-[#465A69] block">Verified Amount</span><strong className="tabular-nums text-[#17446B]">{verifiedRecord.amountLabel}</strong></div>
                )}
              </div>
              <OfficialStampAndSignatureBlock config={letterhead} />
              {onOpenDocument && (
                <div className="pt-2 flex justify-end no-print">
                  <button
                    type="button"
                    onClick={() =>
                      onOpenDocument({
                        kind: verifiedRecord.docType === 'BOARDING_PASS' ? 'BOARDING_PASS' : 'FILLED_FORM',
                        docRef: verifiedRecord.ref,
                        recipientTitle: verifiedRecord.branch,
                        recipientSubtitle: `Registry Status: ${verifiedRecord.status}`,
                        subjectLine: `Verification Certificate — ${verifiedRecord.title}`,
                        issueDate: verifiedRecord.issuedAt,
                        validUntilOrPeriod: verifiedRecord.status,
                        metaFields: [
                          { label: 'Verified Reference', value: verifiedRecord.ref },
                          { label: 'Document Category', value: verifiedRecord.docType },
                          { label: 'Issuing Branch', value: verifiedRecord.branch },
                          { label: 'Registry Summary', value: verifiedRecord.summary },
                          ...(verifiedRecord.amountLabel
                            ? [{ label: 'Verified Value', value: verifiedRecord.amountLabel }]
                            : []),
                        ],
                        lineItems: [],
                        notes: 'Authenticated against official CamTransport QR Registry.',
                      })
                    }
                    className="erp-btn-primary inline-flex items-center gap-2 text-xs"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    <span>Preview & Print Official Certificate</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      ) : selectedRoute === '/account/bookings' ? (
        <CustomerLiveBookingsPanel
          locale={locale}
          onBookNew={() => navigateSurfaceRoute('/account')}
          onShowQr={(ref) => {
            setTicketVerifyInput(ref);
            navigateSurfaceRoute('/account/tickets/:id');
          }}
          onOpenDocument={onOpenDocument}
        />
      ) : selectedRoute === '/account/parcels' ? (
        <div className="erp-panel p-5 space-y-4 text-sm">
          <h2 className="text-lg font-bold text-[#172B3A] inline-flex items-center gap-2">
            <Package className="w-5 h-5 text-[#17446B]" aria-hidden="true" />
            <span>My Sent & Received Parcels</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {store.parcels.map((p) => (
              <div key={p.waybill} className="erp-panel-muted p-4 space-y-2 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold tabular-nums text-[#172B3A]">{p.waybill}</div>
                  <div className="text-xs text-[#465A69]">{p.originBranchId} → {p.destCity} ({p.weightKg} kg) · Bay {p.bayBinCode}</div>
                  <div><StatusLabel tone="info" label={p.status.replace(/_/g, ' ')} /></div>
                  <button
                    type="button"
                    onClick={() => {
                      setTrackRef(p.waybill);
                      navigateSurfaceRoute('/account');
                    }}
                    className="text-xs font-semibold text-[#17446B] underline inline-flex items-center gap-1 pt-1"
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>View Live Timeline</span>
                  </button>
                </div>
                <QrCodeDisplay
                  docRef={p.waybill}
                  docType="PARCEL_WAYBILL"
                  size={72}
                  showVerifyLink={true}
                  onOpenVerify={(ref, tp) => {
                    setTicketVerifyInput(ref);
                    setVerifyDocTypeHint(tp);
                    navigateSurfaceRoute('/account/tickets/:id');
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      ) : selectedRoute === '/account/rewards' ? (
        <div className="erp-panel p-5 space-y-4 text-sm max-w-2xl">
          <h2 className="text-lg font-bold text-[#172B3A] inline-flex items-center gap-2">
            <Award className="w-5 h-5 text-[#7A4600]" aria-hidden="true" />
            <span>Loyalty Points &amp; Travel Rewards</span>
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 erp-panel-muted p-4">
            <div>
              <span className="text-xs text-[#465A69] block">Available Points (Live)</span>
              <strong className="text-lg tabular-nums text-[#17446B]">
                {store.customerLoyaltyPoints.toLocaleString('fr-FR')} pts
              </strong>
            </div>
            <div>
              <span className="text-xs text-[#465A69] block">Membership Tier</span>
              <strong>{store.customerLoyaltyPoints >= 2000 ? 'Gold VIP Traveler' : 'Silver Traveler'}</strong>
            </div>
            <div>
              <span className="text-xs text-[#465A69] block">Redemption Rate</span>
              <strong>500 pts = 1 500 XAF Voucher</strong>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={store.customerLoyaltyPoints < 500}
              onClick={() => {
                const res = ErpUnifiedStore.redeemLoyaltyVoucher(500, 1500);
                if (!res.ok) {
                  setSurfaceFeedback({ tone: 'warning', text: res.error || 'Insufficient points.' });
                  return;
                }
                setSurfaceFeedback({
                  tone: 'success',
                  text: `Voucher ${res.code} (-1 500 XAF) issued! Enter it in Checkout Promo Code or click Use in Checkout.`,
                });
              }}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Award className="w-4 h-4" aria-hidden="true" />
              <span>Redeem 500 pts for 1 500 XAF Voucher</span>
            </button>
          </div>
          {store.loyaltyVouchers.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-[#EDF2F6]">
              <div className="text-xs font-bold text-[#465A69] uppercase">My Active Vouchers</div>
              {store.loyaltyVouchers.map((v) => (
                <div key={v.code} className="erp-panel-muted p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#17446B]">{v.code}</span>
                    <span className="text-[#465A69] ml-2">(-{formatXaf(v.discountXaf, locale)})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateSurfaceRoute('/checkout')}
                    className="erp-btn-secondary min-h-[32px] px-3 text-xs"
                  >
                    Use in Checkout
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : selectedRoute === '/account/profile' ? (
        <div className="erp-panel p-5 space-y-4 text-sm max-w-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[#172B3A] inline-flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#17446B]" aria-hidden="true" />
              <span>Profile & Privacy Preferences</span>
            </h2>
            <AutoSaveStatusIndicator
              status={profileForm.autoSaveStatus}
              label={profileForm.autoSaveLabel}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cli-prof-name" className="block font-semibold mb-1">Full Name *</label>
              <input
                id="cli-prof-name"
                type="text"
                value={profileForm.values.name}
                onChange={(e) => profileForm.setField('name', e.target.value)}
                className="erp-input w-full"
              />
              {profileForm.errors.name && (
                <p className="text-xs font-semibold text-[#A12222] mt-1">{profileForm.errors.name}</p>
              )}
            </div>
            <div>
              <label htmlFor="cli-prof-phone" className="block font-semibold mb-1">Verified Mobile *</label>
              <input
                id="cli-prof-phone"
                type="tel"
                value={profileForm.values.phone}
                onChange={(e) => profileForm.setField('phone', e.target.value)}
                className="erp-input w-full tabular-nums"
              />
              {profileForm.errors.phone && (
                <p className="text-xs font-semibold text-[#A12222] mt-1">{profileForm.errors.phone}</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cli-prof-email" className="block font-semibold mb-1">Email Address</label>
              <input
                id="cli-prof-email"
                type="email"
                value={profileForm.values.email}
                onChange={(e) => profileForm.setField('email', e.target.value)}
                className="erp-input w-full"
              />
            </div>
          </div>
          <button
            type="button"
            disabled={profileForm.isSubmitting}
            onClick={() =>
              void profileForm.handleSubmit(() => {
                setSurfaceFeedback({
                  tone: 'success',
                  text: 'Client profile and notification preferences updated.',
                });
              })
            }
            className="erp-btn-primary inline-flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Save Profile Settings</span>
          </button>
        </div>
      ) : selectedRoute === '/account/notifications' ? (
        <div className="erp-panel p-5 space-y-3 text-sm max-w-2xl">
          <h2 className="text-lg font-bold text-[#172B3A] inline-flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#17446B]" aria-hidden="true" />
            <span>Live Trip, Parcel &amp; Support Notifications</span>
          </h2>
          <div className="space-y-2">
            {store.bookings.slice(0, 3).map((bk) => (
              <div key={bk.id} className="erp-panel-muted p-3.5">
                <div className="font-bold text-[#172B3A]">
                  Ticket {bk.ticketRef} — {bk.status.replace(/_/g, ' ')} ({bk.tripCode})
                </div>
                <div className="text-xs text-[#465A69]">
                  {bk.routeLabel} · Seat(s) {bk.seats.join(', ')} · Paid {formatXaf(bk.totalPaidXaf, locale)} ({bk.paymentMethod})
                </div>
              </div>
            ))}
            {store.parcels.slice(0, 2).map((p) => (
              <div key={p.waybill} className="erp-panel-muted p-3.5">
                <div className="font-bold text-[#172B3A]">
                  Parcel {p.waybill} — {p.status.replace(/_/g, ' ')}
                </div>
                <div className="text-xs text-[#465A69]">
                  {p.originBranchId} → {p.destCity} · Staging {p.bayBinCode} · {p.weightKg} kg
                </div>
              </div>
            ))}
            {store.supportCases.slice(0, 2).map((cs) => (
              <div key={cs.caseId} className="erp-panel-muted p-3.5">
                <div className="font-bold text-[#172B3A]">
                  Support Case {cs.caseId} — {cs.status.replace(/_/g, ' ')}
                </div>
                <div className="text-xs text-[#465A69]">
                  {cs.subjectRef} · SLA {cs.slaHoursRemaining}h remaining
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : selectedRoute === '/checkout' || selectedRoute === '/payment/status/:reference' || selectedRoute === '/travel/:tripId/seats' ? (
        <EnhancedCheckoutPanel
          tripId={bookingTripId}
          initialSeat={bookingSeat}
          initialPaxName={bookingPaxName}
          initialPaxPhone={bookingPaxPhone}
          channel={mode}
          locale={locale}
          onOpenDocument={onOpenDocument}
          onNavigateRoute={navigateSurfaceRoute}
          onRecordAudit={onRecordAudit}
        />
      ) : selectedRoute === '/account/pass' ? (
        <div className="erp-panel p-5 space-y-4 text-sm max-w-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-[#172B3A]">Digital Travel Pass ({store.customerPass.tier})</h2>
              <p className="text-xs text-[#465A69]">Utilisable directement au Checkout (-1 trajet) · Synchronisé au Grand Livre</p>
            </div>
            {onOpenDocument && (
              <button
                type="button"
                onClick={() =>
                  onOpenDocument({
                    kind: 'BOARDING_PASS',
                    docRef: store.customerPass.passId,
                    recipientTitle: profileForm.values.name || 'Hervé Mballa',
                    recipientSubtitle: `${store.customerPass.tier} Traveler Tier · Multi-Corridor Pass`,
                    subjectLine: 'VIP Digital Commuter Travel Pass',
                    issueDate: new Date().toISOString().slice(0, 10),
                    validUntilOrPeriod: `Valid until ${store.customerPass.expiresAt}`,
                    metaFields: [
                      { label: 'Pass ID', value: store.customerPass.passId },
                      { label: 'Remaining Trips', value: `${store.customerPass.remainingTrips} Trips` },
                      { label: 'Trips Completed', value: `${store.customerPass.totalTripsUsed} Trips` },
                      { label: 'Estimated CO2 Saved', value: `${store.customerPass.co2SavedKg.toFixed(1)} kgCO2e` },
                      { label: 'Mobile Verified', value: profileForm.values.phone || '+237 677 88 99 10' },
                    ],
                    lineItems: [],
                    notes: 'Present Pass ID and QR code at boarding gate or agency counter.',
                  })
                }
                className="erp-btn-secondary text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Travel Pass</span>
              </button>
            )}
          </div>
          <div className="erp-panel-muted p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-[220px]">
              <div className="flex justify-between"><span>Tier &amp; Status</span><strong className="text-[#176448]">{store.customerPass.tier} · Active</strong></div>
              <div className="flex justify-between"><span>Pass ID</span><strong className="tabular-nums font-mono">{store.customerPass.passId}</strong></div>
              <div className="flex justify-between"><span>Remaining Trips</span><strong className="tabular-nums text-[#17446B]">{store.customerPass.remainingTrips} Trips</strong></div>
              <div className="flex justify-between"><span>Completed Trips</span><strong className="tabular-nums">{store.customerPass.totalTripsUsed} Trips</strong></div>
              <div className="flex justify-between"><span>Estimated CO2 Saved</span><strong className="tabular-nums">{store.customerPass.co2SavedKg.toFixed(1)} kgCO2e</strong></div>
              <div className="flex justify-between"><span>Valid Until</span><strong className="tabular-nums">{store.customerPass.expiresAt}</strong></div>
            </div>
            <QrCodeDisplay docRef={store.customerPass.passId} docType="TRAVEL_PASS" size={88} />
          </div>
          <div className="border-t border-[#EDF2F6] pt-3 space-y-2">
            <div className="text-xs font-bold text-[#172B3A]">Recharge Travel Pass (Instant Mobile Money + GL Revenue Sync)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const res = ErpUnifiedStore.topUpTravelPass(5, 32500, 'MTN_MOMO');
                  onRecordAudit({
                    eventKey: `PASS-${Date.now().toString().slice(-5)}`,
                    actor: profileForm.values.phone || 'customer.pwa',
                    role: 'CUSTOMER',
                    command: 'customer.pass.topup.mtn_momo',
                    decision: 'ALLOW',
                    reason: `+5_TRIPS_32500_XAF_GL_${res.journalNo}`,
                  });
                  setSurfaceFeedback({
                    tone: 'success',
                    text: `Pass rechargé (+5 trajets via MTN MoMo) — Solde live : ${store.customerPass.remainingTrips + 5} trajets · GL ${res.journalNo}.`,
                  });
                }}
                className="erp-btn-primary text-xs min-h-[42px]"
              >
                +5 Trajets — 32 500 XAF (MTN MoMo)
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = ErpUnifiedStore.topUpTravelPass(10, 60000, 'ORANGE_MONEY');
                  onRecordAudit({
                    eventKey: `PASS-${Date.now().toString().slice(-5)}`,
                    actor: profileForm.values.phone || 'customer.pwa',
                    role: 'CUSTOMER',
                    command: 'customer.pass.topup.orange_money',
                    decision: 'ALLOW',
                    reason: `+10_TRIPS_60000_XAF_GL_${res.journalNo}`,
                  });
                  setSurfaceFeedback({
                    tone: 'success',
                    text: `Pass rechargé (+10 trajets via Orange Money) — Solde live : ${store.customerPass.remainingTrips + 10} trajets · GL ${res.journalNo}.`,
                  });
                }}
                className="erp-btn-secondary text-xs min-h-[42px]"
              >
                +10 Trajets — 60 000 XAF (Orange Money)
              </button>
            </div>
          </div>
        </div>
      ) : selectedRoute === '/account/support' || selectedRoute === '/support' ? (
        <div className="space-y-4 max-w-3xl">
          <div className="erp-panel p-5 space-y-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#172B3A]">Customer Support</h2>
              <AutoSaveStatusIndicator
                status={supportForm.autoSaveStatus}
                label={supportForm.autoSaveLabel}
              />
            </div>
            <textarea
              rows={3}
              value={supportForm.values.message}
              onChange={(e) => supportForm.setField('message', e.target.value)}
              placeholder="Describe your ticket, parcel, or refund question..."
              className="erp-input w-full"
            />
            <button
              type="button"
              disabled={!supportForm.values.message.trim() || supportForm.isSubmitting}
              onClick={() => {
                void supportForm.handleSubmit(async (vals) => {
                  if (backendStatus === 'JAVA_CONNECTED') {
                    const res = await executeModuleCommandApi(
                      'M20',
                      'crm.m20-p03.create-case',
                      { message: vals.message, route: selectedRoute },
                      false
                    );
                    if (!res.ok) {
                      setSurfaceFeedback({
                        tone: 'warning',
                        text: res.problem?.detail || 'Support inquiry could not be submitted.',
                      });
                      return;
                    }
                  }
                  const createdCase = ErpUnifiedStore.submitSupportCase({
                    branchId: 'BR-YAO-01',
                    customerMask: profileForm.values.phone || '+237 677****10',
                    category: 'TICKET_REFUND',
                    subjectRef: vals.message.trim().slice(0, 80),
                  });
                  onRecordAudit({
                    eventKey: `AUD-${Date.now().toString().slice(-5)}`,
                    actor: mode === 'PUBLIC-WEB' ? 'guest.public' : 'customer.pwa',
                    role: mode === 'PUBLIC-WEB' ? 'PUBLIC' : 'CUSTOMER',
                    command: 'support.case.submit',
                    decision: 'ALLOW',
                    reason: createdCase.caseId,
                  });
                  setSurfaceFeedback({
                    tone: 'success',
                    text: `Support ticket ${createdCase.caseId} opened — now live in Customer Support Desk (M41).`,
                  });
                  supportForm.resetForm();
                });
              }}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Headphones className="w-4 h-4" aria-hidden="true" />
              <span>Submit Inquiry</span>
            </button>
          </div>

          <div className="erp-panel p-5 space-y-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#172B3A]">My Support Tickets (Live M41 Sync · {store.supportCases.length})</h3>
              <span className="text-xs text-[#465A69]">Updated live by Support Agents</span>
            </div>
            <div className="overflow-x-auto border border-[#D6DFE7] rounded-[6px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#EDF2F6] text-[#465A69]">
                  <tr>
                    <th className="p-2.5 font-semibold">Case ID</th>
                    <th className="p-2.5 font-semibold">Category &amp; Subject</th>
                    <th className="p-2.5 font-semibold text-right">SLA</th>
                    <th className="p-2.5 font-semibold text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF2F6] bg-white tabular-nums">
                  {store.supportCases.map((cs) => (
                    <tr key={cs.caseId} className="hover:bg-[#F6F8FA]">
                      <td className="p-2.5 font-mono font-bold text-[#17446B]">{cs.caseId}</td>
                      <td className="p-2.5">
                        <div className="font-semibold text-[#172B3A]">{cs.subjectRef}</div>
                        <div className="text-[11px] text-[#465A69]">{cs.category.replace(/_/g, ' ')} · {cs.branchId}</div>
                      </td>
                      <td className="p-2.5 text-right">{cs.status === 'RESOLVED' ? 'Closed' : `${cs.slaHoursRemaining}h left`}</td>
                      <td className="p-2.5 text-center">
                        <StatusLabel
                          tone={cs.status === 'RESOLVED' ? 'success' : cs.status === 'IN_REVIEW' ? 'info' : 'warning'}
                          label={cs.status.replace(/_/g, ' ')}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5 sm:space-y-6">
          <div id="public-departures-section" className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Left 7 columns: Authentic Scheduled Departures */}
            <div className="lg:col-span-7 space-y-4">
              <div className="erp-panel p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-[#172B3A]">Scheduled Interurban Departures</h2>
                  <span className="text-xs text-[#465A69] tabular-nums">{filteredTrips.length} coaches departing</span>
                </div>

              <div className="space-y-3">
                {filteredTrips.map((tr) => {
                  const seatsLeft = tr.totalSeats - tr.occupiedSeats.length;
                  return (
                    <div key={tr.id} className="border border-[#D6DFE7] rounded-[8px] p-3.5 sm:p-4 bg-white space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="text-sm sm:text-base font-bold text-[#172B3A] inline-flex flex-wrap items-center gap-1.5 sm:gap-2">
                            <span>{tr.originCity}</span>
                            <ArrowRight className="w-4 h-4 text-[#17446B] shrink-0" aria-hidden="true" />
                            <span>{tr.destCity}</span>
                          </div>
                          <div className="text-xs text-[#465A69] flex flex-wrap items-center gap-x-3 gap-y-1 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              {formatDoualaDateTime(tr.departureIso, locale)}
                            </span>
                            <span>{tr.tripCode}</span>
                            <span>{tr.distanceKm} km</span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-base sm:text-lg font-bold text-[#17446B] tabular-nums whitespace-nowrap">
                            {formatXaf(tr.fareXaf, locale)}
                          </div>
                          <div className="text-xs text-[#176448] font-semibold tabular-nums whitespace-nowrap">
                            {seatsLeft} seats left
                          </div>
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-[#EDF2F6] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                        <span className="text-[#465A69]">
                          Coach {tr.vehiclePlate} · Climatisation · USB · Luggage
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setBookingTripId(tr.id);
                            navigateSurfaceRoute('/checkout');
                          }}
                          className="erp-btn-primary w-full sm:w-auto min-h-[44px] py-2 px-4 text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                        >
                          <Armchair className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Select Seat &amp; Checkout</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-2 border-t border-[#EDF2F6] text-xs text-[#465A69] leading-relaxed">
                Corridors: {SYNTHETIC_CORRIDORS.map((c) => `${c.origin} → ${c.destination}`).join(' · ')}
              </div>
            </div>
          </div>

          {/* Right 5 columns: Live Parcel Custody Milestone Stepper & QR Tracking */}
          <div id="public-parcel-tracker" className="lg:col-span-5 erp-panel p-4 sm:p-5 space-y-4">
            <h2 className="text-base sm:text-lg font-bold text-[#172B3A] inline-flex items-center gap-2">
              <Package className="w-5 h-5 text-[#17446B] shrink-0" aria-hidden="true" />
              <span>Track Parcel Waybill</span>
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={trackRef}
                onChange={(e) => setTrackRef(e.target.value)}
                aria-label="Parcel waybill reference"
                className="erp-input flex-1 min-w-0 tabular-nums text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={async () => {
                  if (backendStatus === 'JAVA_CONNECTED') {
                    const res = await fetchPublicParcelApi(trackRef.trim());
                    if (res.ok && res.data) {
                      setLiveTrackedParcel({
                        waybill: String(res.data.waybillNo || trackRef),
                        status: String(res.data.status || 'IN_TRANSIT'),
                        destCity: String(res.data.destination || 'Terminal'),
                      });
                      setSurfaceFeedback({
                        tone: 'info',
                        text: `Updated parcel status for ${trackRef}.`,
                      });
                      return;
                    }
                  }
                  setLiveTrackedParcel(null);
                  setSurfaceFeedback({
                    tone: 'info',
                    text: `Showing live custody status for ${trackRef}.`,
                  });
                }}
                className="erp-btn-secondary shrink-0 px-3 sm:px-4 text-xs sm:text-sm inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Search className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Track</span>
              </button>
            </div>

            {trackedParcel ? (
              <div className="space-y-4">
                <div className="erp-panel-muted p-3.5 sm:p-4 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex justify-between gap-2"><span>Waybill</span><strong className="tabular-nums truncate">{trackedParcel.waybill}</strong></div>
                    <div className="flex justify-between gap-2"><span>Status</span><StatusLabel tone="info" label={trackedParcel.status.replace(/_/g, ' ')} /></div>
                    <div className="flex justify-between gap-2"><span>Destination</span><strong className="truncate">{trackedParcel.destCity}</strong></div>
                    <div className="flex justify-between gap-2"><span>Contact Details</span><span className="text-[#7A4600] font-semibold">Protected</span></div>
                    {onOpenDocument && (
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenDocument({
                              kind: 'PARCEL_WAYBILL',
                              docRef: trackedParcel.waybill,
                              recipientTitle: trackedParcel.destCity,
                              recipientSubtitle: `Live Custody Status: ${trackedParcel.status.replace(/_/g, ' ')}`,
                              subjectLine: `Tracked Parcel Waybill — ${trackedParcel.destCity}`,
                              issueDate: formatDoualaDateTime(new Date().toISOString(), locale),
                              validUntilOrPeriod: trackedParcel.status.replace(/_/g, ' '),
                              metaFields: [
                                { label: 'Waybill Reference', value: trackedParcel.waybill },
                                { label: 'Current Custody Stage', value: trackedParcel.status.replace(/_/g, ' ') },
                                { label: 'Destination Terminal', value: trackedParcel.destCity },
                                ...activeTimeline.map((st, idx) => ({
                                  label: `Checkpoint ${idx + 1}`,
                                  value: `${st.step} (${st.location} · ${st.timestamp})`,
                                })),
                              ],
                              lineItems: [],
                              notes: 'Generated from CamTransport Public Chain-of-Custody Telemetry.',
                            })
                          }
                          className="erp-btn-secondary min-h-[36px] px-3 py-1 text-xs inline-flex items-center gap-1.5"
                        >
                          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Print Waybill &amp; Timeline</span>
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="self-center sm:self-start shrink-0">
                    <QrCodeDisplay
                      docRef={trackedParcel.waybill}
                      docType="PARCEL_WAYBILL"
                      size={76}
                      showVerifyLink={true}
                      onOpenVerify={(ref, tp) => {
                        setTicketVerifyInput(ref);
                        setVerifyDocTypeHint(tp);
                        navigateSurfaceRoute(mode === 'CUSTOMER-PWA' ? '/account/tickets/:id' : '/tickets/verify');
                      }}
                    />
                  </div>
                </div>

                <div className="border border-[#D6DFE7] rounded-[8px] p-3.5 sm:p-4 bg-white space-y-3">
                  <div className="text-xs font-bold uppercase text-[#465A69]">Live Chain-of-Custody Timeline</div>
                  <ol className="space-y-2.5">
                    {activeTimeline.map((st, idx) => (
                      <li key={idx} className="flex items-start gap-2.5 text-xs">
                        <span
                          className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${
                            st.done ? 'bg-[#176448]' : 'bg-[#D6DFE7]'
                          }`}
                        />
                        <div className="flex-1 flex justify-between gap-2 min-w-0">
                          <div className="min-w-0">
                            <div className={`font-semibold ${st.done ? 'text-[#172B3A]' : 'text-[#465A69]'}`}>{st.step}</div>
                            <div className="text-[#465A69] truncate">{st.location}</div>
                          </div>
                          <span className="tabular-nums text-[#465A69] shrink-0">{st.timestamp}</span>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            ) : (
              <div className="text-sm text-[#465A69]">Enter a valid waybill reference (e.g. WB-YAO-88412).</div>
            )}
          </div>
        </div>

        {/* Advanced Transport Technology & Fleet Engineering Showcase */}
        {mode === 'PUBLIC-WEB' && (
          <section aria-label="Fleet Engineering and Terminal Technology" className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6">
            <div className="erp-panel overflow-hidden flex flex-col h-full">
              <div className="aspect-[16/10] sm:aspect-[4/3] bg-[#EDF2F6] overflow-hidden border-b border-[#D6DFE7]">
                {!cabinImgFailed ? (
                  <img
                    src={vipCabinInteriorImg}
                    alt="Executive VIP motorcoach leather cabin interior with USB-C power"
                    referrerPolicy="no-referrer"
                    onError={() => setCabinImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#EDF2F6] text-[#17446B]">
                    <Armchair className="w-12 h-12" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="p-4 sm:p-5 space-y-2.5 flex-1 flex flex-col">
                <div className="text-xs text-[#465A69] font-semibold">
                  Onboard Experience · Wi-Fi Telemetry · Power at Every Seat
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#172B3A]">
                  01. Executive Cabin Engineering &amp; Digital Boarding
                </h3>
                <p className="text-xs sm:text-sm text-[#465A69] leading-relaxed">
                  Every VIP coach features panoramic laminated glass, air-ride acoustic suspension, individual USB-C charging ports, and offline-capable QR gate boarding linked directly to our Yaoundé–Douala dispatch center.
                </p>
                <div className="mt-auto pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-[#17446B]">
                  <span className="inline-flex items-center gap-1.5"><Wifi className="w-4 h-4 shrink-0" aria-hidden="true" /> Cabin Wi-Fi</span>
                  <span className="inline-flex items-center gap-1.5"><Cpu className="w-4 h-4 shrink-0" aria-hidden="true" /> Safety Clearance</span>
                </div>
              </div>
            </div>

            <div className="erp-panel overflow-hidden flex flex-col h-full">
              <div className="aspect-[16/10] sm:aspect-[4/3] bg-[#EDF2F6] overflow-hidden border-b border-[#D6DFE7]">
                {!hubImgFailed ? (
                  <img
                    src={techDispatchHubImg}
                    alt="Automated departure terminal concourse and self-check-in kiosks"
                    referrerPolicy="no-referrer"
                    onError={() => setHubImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[#EDF2F6] text-[#17446B]">
                    <Building2 className="w-12 h-12" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="p-4 sm:p-5 space-y-2.5 flex-1 flex flex-col">
                <div className="text-xs text-[#465A69] font-semibold">
                  Smart Terminals · Automated Waybills · Real-Time Proof
                </div>
                <h3 className="text-base sm:text-lg font-bold text-[#172B3A]">
                  02. Intelligent Terminal Hubs &amp; Parcel Custody
                </h3>
                <p className="text-xs sm:text-sm text-[#465A69] leading-relaxed">
                  High-speed terminal self-check-in kiosks, GPS-monitored interurban relays, and cryptographically signed digital receipts let travelers and corporate freight clients track every kilometer with zero paperwork.
                </p>
                <div className="mt-auto pt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-[#17446B]">
                  <span className="inline-flex items-center gap-1.5"><Compass className="w-4 h-4 shrink-0" aria-hidden="true" /> Live Dispatch</span>
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" /> Custody Signatures</span>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
      )}

      {/* Interactive Seat Selection Popup Modal */}
      <QuickPopupModal
        open={Boolean(activeBookingTrip)}
        title={activeBookingTrip ? `Select Seat — ${activeBookingTrip.originCity} → ${activeBookingTrip.destCity}` : ''}
        locale={locale}
        autoSaveStatus={bookingForm.autoSaveStatus}
        autoSaveLabel={bookingForm.autoSaveLabel}
        isSubmitting={bookingForm.isSubmitting}
        onClose={() => setBookingTripId(null)}
        onSubmit={() =>
          bookingForm.handleSubmit(() => {
            navigateSurfaceRoute('/checkout');
            setSurfaceFeedback({
              tone: 'info',
              text: `Seat ${bookingSeat} reserved. Complete payment below.`,
            });
          })
        }
        submitLabel="Proceed to Mobile Checkout"
      >
        {activeBookingTrip && (
          <div className="space-y-4 text-sm">
            <SeatMapAndList
              totalSeats={activeBookingTrip.totalSeats}
              occupiedSeats={activeBookingTrip.occupiedSeats}
              heldSeats={activeBookingTrip.heldSeats}
              blockedSeats={activeBookingTrip.blockedSeats}
              selectedSeat={bookingSeat}
              onSelectSeat={(seat) => bookingForm.setField('seat', seat)}
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#EDF2F6]">
              <div>
                <label htmlFor="pub-book-name" className="block font-semibold mb-1">Passenger Name</label>
                <input
                  id="pub-book-name"
                  type="text"
                  value={bookingPaxName}
                  onChange={(e) => bookingForm.setField('paxName', e.target.value)}
                  placeholder="Enter full name..."
                  className="erp-input w-full"
                />
              </div>
              <div>
                <label htmlFor="pub-book-phone" className="block font-semibold mb-1">Mobile Money Number</label>
                <input
                  id="pub-book-phone"
                  type="tel"
                  value={bookingPaxPhone}
                  onChange={(e) => bookingForm.setField('paxPhone', e.target.value)}
                  placeholder="+237 6..."
                  className="erp-input w-full tabular-nums"
                />
              </div>
            </div>
          </div>
        )}
      </QuickPopupModal>

      {mode === 'PUBLIC-WEB' && (
        <>
          <footer className="bg-[#123653] text-white rounded-[8px] border border-[#245E9B] overflow-hidden mt-6 sm:mt-8 no-print">
            <div className="p-5 sm:p-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
              <div className="space-y-2.5">
                <div className="text-base font-bold text-white flex items-center gap-2">
                  <Bus className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
                  <span>{letterhead?.agencyName || 'CamTransport Interurbain S.A.'}</span>
                </div>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  {letterhead?.slogan || 'Transport Express & Logistique Interurbaine — Cameroun'}
                </p>
                <div className="text-xs text-[#CBD5E1] tabular-nums space-y-0.5 pt-1">
                  <div>NIU: {letterhead?.niuTaxId || 'M012400091827K'}</div>
                  <div>RCCM: {letterhead?.rccmNumber || 'RC/YAE/2018/B/1429'}</div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wide text-[#CBD5E1]">
                  Passenger Portal
                </div>
                <ul className="space-y-1 text-xs">
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateSurfaceRoute('/')}
                      className="text-white hover:underline min-h-[36px] inline-flex items-center gap-1.5"
                    >
                      <Bus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Book VIP Departures</span>
                    </button>
                  </li>
                  {onOpenClientAccount && (
                    <li>
                      <button
                        type="button"
                        onClick={onOpenClientAccount}
                        className="text-white hover:underline min-h-[36px] inline-flex items-center gap-1.5"
                      >
                        <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Client Account &amp; Pass</span>
                      </button>
                    </li>
                  )}
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateSurfaceRoute('/tickets/verify')}
                      className="text-white hover:underline min-h-[36px] inline-flex items-center gap-1.5"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Verify Ticket &amp; QR</span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateSurfaceRoute('/branches')}
                      className="text-white hover:underline min-h-[36px] inline-flex items-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Terminals &amp; Lounges</span>
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wide text-[#CBD5E1]">
                  Freight &amp; Support
                </div>
                <ul className="space-y-1 text-xs">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        navigateSurfaceRoute('/');
                        document.getElementById('public-parcel-tracker')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="text-white hover:underline min-h-[36px] inline-flex items-center gap-1.5"
                    >
                      <Package className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Track Parcel Waybill</span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateSurfaceRoute('/checkout')}
                      className="text-white hover:underline min-h-[36px] inline-flex items-center gap-1.5"
                    >
                      <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>MTN MoMo &amp; Orange Pay</span>
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      onClick={() => navigateSurfaceRoute('/support')}
                      className="text-white hover:underline min-h-[36px] inline-flex items-center gap-1.5"
                    >
                      <Headphones className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Customer Care &amp; Claims</span>
                    </button>
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wide text-[#CBD5E1]">
                  Head Office &amp; Dispatch
                </div>
                <div className="text-xs text-[#D6DFE7] space-y-1.5">
                  <div className="inline-flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
                    <span>{letterhead?.poBox || 'BP 4182 Yaoundé'} · {letterhead?.city || 'Yaoundé & Douala, Cameroun'}</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5 tabular-nums">
                    <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{letterhead?.phone || '+237 222 33 44 55'}</span>
                  </div>
                  <div className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{letterhead?.email || 'direction@camtransport.cm'}</span>
                  </div>
                  <div className="text-[#CBD5E1] pt-1">24/7 Dispatch Desk · Africa/Douala (UTC+1)</div>
                </div>
              </div>
            </div>

            <div className="px-5 sm:px-8 py-4 border-t border-[#245E9B] bg-[#0E2B44] flex flex-wrap items-center justify-between gap-3 text-xs text-[#CBD5E1]">
              <div>
                © 2026 {letterhead?.agencyName || 'CamTransport Interurbain S.A.'} · All operational rights reserved.
              </div>
              <div className="flex flex-wrap items-center gap-3 sm:gap-4">
                <span>Douala · Yaoundé · Bafoussam · Kribi · Garoua</span>
                {onOpenClientAccount && (
                  <button
                    type="button"
                    onClick={onOpenClientAccount}
                    className="text-white font-semibold hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Client Account</span>
                  </button>
                )}
              </div>
            </div>
          </footer>

          <nav
            aria-label="Public portal mobile navigation"
            className="fixed bottom-0 inset-x-0 bg-white border-t border-[#D6DFE7] grid grid-cols-5 items-center py-0.5 px-1 font-semibold md:hidden z-40 no-print"
          >
            <button
              type="button"
              onClick={() => {
                navigateSurfaceRoute('/');
                document.getElementById('public-departures-section')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className={`min-h-[44px] px-1 py-0.5 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-xs ${
                selectedRoute === '/' || selectedRoute === '/search' ? 'bg-[#17446B] text-white' : 'text-[#172B3A]'
              }`}
            >
              <Bus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">Trips</span>
            </button>
            <button
              type="button"
              onClick={() => {
                navigateSurfaceRoute('/');
                document.getElementById('public-parcel-tracker')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="min-h-[44px] px-1 py-0.5 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-xs text-[#172B3A]"
            >
              <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">Track</span>
            </button>
            <button
              type="button"
              onClick={() => navigateSurfaceRoute('/tickets/verify')}
              className={`min-h-[44px] px-1 py-0.5 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-xs ${
                selectedRoute === '/tickets/verify' ? 'bg-[#17446B] text-white' : 'text-[#172B3A]'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">Verify</span>
            </button>
            <button
              type="button"
              onClick={() => navigateSurfaceRoute('/branches')}
              className={`min-h-[44px] px-1 py-0.5 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-xs ${
                selectedRoute === '/branches' ? 'bg-[#17446B] text-white' : 'text-[#172B3A]'
              }`}
            >
              <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">Hubs</span>
            </button>
            {onOpenClientAccount ? (
              <button
                type="button"
                onClick={onOpenClientAccount}
                className="min-h-[44px] px-1 py-0.5 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-xs text-[#17446B]"
              >
                <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">Account</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateSurfaceRoute('/support')}
                className="min-h-[44px] px-1 py-0.5 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-xs text-[#172B3A]"
              >
                <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">Help</span>
              </button>
            )}
          </nav>
        </>
      )}

      {mode === 'CUSTOMER-PWA' && (
        <nav
          aria-label="Customer mobile tabs"
          className="fixed bottom-0 inset-x-0 bg-white border-t border-[#D6DFE7] grid grid-cols-5 items-center py-0.5 px-1 text-xs font-semibold md:hidden z-40 no-print"
        >
          {[
            { label: 'Home', route: '/account', Icon: Home },
            { label: 'Tickets', route: '/account/tickets/:id', Icon: Ticket },
            { label: 'Parcels', route: '/account/parcels', Icon: Package },
            { label: 'Pass', route: '/account/pass', Icon: Award },
            { label: 'Help', route: '/account/support', Icon: Headphones },
          ].map(({ label, route, Icon }) => (
            <button
              key={route}
              type="button"
              onClick={() => navigateSurfaceRoute(route)}
              className={`min-h-[44px] px-1 py-0.5 rounded-[4px] flex flex-col items-center justify-center gap-0.5 text-xs ${
                selectedRoute === route ? 'bg-[#17446B] text-white' : 'text-[#172B3A]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate max-w-full">{label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
};

export const FieldRoleSurface: React.FC<{
  surface:
    | 'CREW-WORKSPACE'
    | 'RECEPTION-WORKSPACE'
    | 'LOGISTICS-WORKSPACE'
    | 'WORKSHOP-WORKSPACE'
    | 'EMPLOYEE-SELF-SERVICE';
  locale: LocaleCode;
  roleCode: string;
  branchId?: string;
  isOffline?: boolean;
  backendStatus?: BackendConnectionStatus;
  formDrafts?: Record<string, Record<string, string>>;
  onSaveDraft?: (draftKey: string, values: Record<string, string>) => void;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
  employeeSection?: EmployeePortalSection;
  onChangeEmployeeSection?: (section: EmployeePortalSection) => void;
  onRecordAudit: AuditRecorder;
}> = ({
  surface,
  locale,
  roleCode,
  branchId = 'BR-YAO-01',
  isOffline = false,
  backendStatus = 'UNAVAILABLE_IN_PREVIEW',
  formDrafts,
  onSaveDraft,
  onOpenDocument,
  employeeSection = 'OVERVIEW',
  onChangeEmployeeSection,
  onRecordAudit,
}) => {
  const [confirmBanner, setConfirmBanner] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [internalEmpSection, setInternalEmpSection] = useState<EmployeePortalSection>(employeeSection);
  const activeEmpSection = onChangeEmployeeSection ? employeeSection : internalEmpSection;
  const setActiveEmpSection = onChangeEmployeeSection || setInternalEmpSection;

  const crewScanForm = useAutoSaveForm({
    formKey: 'FIELD_CREW_SCAN',
    initialValues: {
      scanInput: 'WB-YAO-88412',
    },
    persistedValues: formDrafts?.FIELD_CREW_SCAN,
    moduleId: 'M08',
    roleCode,
    isOffline,
    backendStatus,
    onSyncDraft: onSaveDraft,
  });
  const fieldStore = useErpStore();

  return (
    <div className="space-y-6">
      <div className="erp-panel p-5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#172B3A]">
          {surface === 'CREW-WORKSPACE' &&
            (roleCode === 'DRIVER'
              ? 'Driver Duty, Pre-Trip Inspection & Telemetry'
              : 'Onboard Hostess & Conductor Cabin Service')}
          {surface === 'RECEPTION-WORKSPACE' && 'Terminal Reception, VIP Check-In & Lost & Found'}
          {surface === 'LOGISTICS-WORKSPACE' && 'Logistics, Warehouse Staging & COD Delivery Control'}
          {surface === 'WORKSHOP-WORKSPACE' &&
            (roleCode === 'WORKSHOP_MANAGER'
              ? 'Workshop Manager Control & Safety Release'
              : 'Mechanic Job Cards & Parts Requisition')}
          {surface === 'EMPLOYEE-SELF-SERVICE' && 'Employee Self-Service Portal'}
        </h1>
      </div>

      {confirmBanner && (
        <FeedbackBanner
          tone={confirmBanner.tone}
          text={confirmBanner.text}
          dismissLabel={t(locale, 'dismiss')}
          onDismiss={() => setConfirmBanner(null)}
        />
      )}

      {surface === 'CREW-WORKSPACE' && (
        <div className="space-y-6">
          {roleCode === 'DRIVER' ? (
            <DriverDutyWorkspace
              roleCode={roleCode}
              branchId={branchId}
              locale={locale}
              onRecordAudit={onRecordAudit}
            />
          ) : (
            <HostessOnboardWorkspace
              roleCode={roleCode}
              branchId={branchId}
              locale={locale}
              onRecordAudit={onRecordAudit}
            />
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm">
            <div className="erp-panel p-5 space-y-3">
              <h2 className="text-base font-bold text-[#172B3A]">Assigned Departures &amp; Gate Clearance</h2>
              {fieldStore.trips.map((tr) => (
                <div key={tr.id} className="erp-panel-muted p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-[#172B3A]">{tr.tripCode} · {tr.originCity} → {tr.destCity}</div>
                    <div className="text-[#465A69] tabular-nums text-xs">
                      Coach {tr.vehiclePlate} · {tr.occupiedSeats.length}/{tr.totalSeats} boarded · {tr.safetyCleared ? 'Safety Cleared' : 'Safety Hold'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!tr.safetyCleared) {
                        onRecordAudit({
                          eventKey: `AUD-${Date.now().toString().slice(-5)}`,
                          actor: roleCode.toLowerCase(),
                          role: roleCode,
                          command: 'dispatch.crew.depart',
                          decision: 'DENY',
                          reason: 'MISSING_INDEPENDENT_SAFETY_RELEASE',
                        });
                        setConfirmBanner({
                          tone: 'danger',
                          text: `Departure held for ${tr.vehiclePlate}: independent Safety Officer inspection required.`,
                        });
                        return;
                      }
                      if (backendStatus === 'JAVA_CONNECTED') {
                        const res = await executeModuleCommandApi(
                          'M07',
                          'dispatch.m07-p01.dispatch-trip',
                          { tripCode: tr.tripCode, boardedCount: tr.occupiedSeats.length },
                          false
                        );
                        if (!res.ok) {
                          setConfirmBanner({
                            tone: 'danger',
                            text: res.problem?.detail || 'Manifest confirmation rejected.',
                          });
                          return;
                        }
                      }
                      onRecordAudit({
                        eventKey: `AUD-${Date.now().toString().slice(-5)}`,
                        actor: roleCode.toLowerCase(),
                        role: roleCode,
                        command: 'boarding.crew.verify-manifest',
                        decision: 'ALLOW',
                        reason: `${tr.tripCode}_BOARDED`,
                      });
                      setConfirmBanner({
                        tone: 'success',
                        text: `Boarding manifest confirmed for ${tr.tripCode} (${tr.occupiedSeats.length} passengers).`,
                      });
                    }}
                    className={`${tr.safetyCleared ? 'erp-btn-primary' : 'erp-btn-danger'} inline-flex items-center gap-1.5`}
                  >
                    {tr.safetyCleared ? (
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>{tr.safetyCleared ? 'Confirm Manifest' : 'Safety Hold'}</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="erp-panel p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-[#172B3A]">Gate Boarding Scan</h2>
                <AutoSaveStatusIndicator
                  status={crewScanForm.autoSaveStatus}
                  label={crewScanForm.autoSaveLabel}
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={crewScanForm.values.scanInput}
                  onChange={(e) => crewScanForm.setField('scanInput', e.target.value)}
                  className="erp-input flex-1 tabular-nums"
                  aria-label="Scan boarding QR token"
                />
                <button
                  type="button"
                  disabled={crewScanForm.isSubmitting}
                  onClick={() => {
                    void crewScanForm.handleSubmit(async (vals) => {
                      if (backendStatus === 'JAVA_CONNECTED') {
                        const res = await executeModuleCommandApi(
                          'M08',
                          'ticketing.m08-p04.scan-ticket',
                          { token: vals.scanInput },
                          false
                        );
                        if (!res.ok) {
                          setConfirmBanner({
                            tone: 'danger',
                            text: res.problem?.detail || 'Boarding scan rejected.',
                          });
                          return;
                        }
                      }
                      onRecordAudit({
                        eventKey: `AUD-${Date.now().toString().slice(-5)}`,
                        actor: roleCode.toLowerCase(),
                        role: roleCode,
                        command: 'boarding.m08-p04.scan-ticket',
                        decision: 'ALLOW',
                        reason: `SCANNED_${vals.scanInput}`,
                      });
                      setConfirmBanner({
                        tone: 'success',
                        text: `Verified boarding scan for ${vals.scanInput} at ${formatDoualaDateTime(new Date().toISOString(), locale)}.`,
                      });
                    });
                  }}
                  className="erp-btn-primary inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                  <span>Verify Scan</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {surface === 'RECEPTION-WORKSPACE' && (
        <ReceptionistFrontDeskWorkspace
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          onRecordAudit={onRecordAudit}
        />
      )}

      {surface === 'LOGISTICS-WORKSPACE' && (
        <LogisticsSeparatedWorkspace
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          onRecordAudit={onRecordAudit}
        />
      )}

      {surface === 'WORKSHOP-WORKSPACE' && (
        <WorkshopSeparatedWorkspace
          roleCode={roleCode}
          branchId={branchId}
          locale={locale}
          onRecordAudit={onRecordAudit}
        />
      )}

      {surface === 'EMPLOYEE-SELF-SERVICE' && (
        <EmployeePortalWorkspace
          activeSection={activeEmpSection}
          onChangeSection={setActiveEmpSection}
          locale={locale}
          roleCode={roleCode}
          isOffline={isOffline}
          backendStatus={backendStatus}
          formDrafts={formDrafts}
          onSaveDraft={onSaveDraft}
          onOpenDocument={onOpenDocument}
          onRecordAudit={onRecordAudit}
        />
      )}
    </div>
  );
};
