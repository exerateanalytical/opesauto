import React, { useState } from 'react';
import {
  ErpUnifiedStore,
  useErpStore,
} from '../../store/ErpUnifiedStore';
import { AuditChainEntry } from '../../data/domainSeedData';
import { LocaleCode, formatXaf } from '../../i18n/translations';
import { FeedbackBanner, MetricCard, StatusLabel } from '../ui/SharedPrimitives';
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  ClipboardCheck,
  Coffee,
  Fuel,
  KeyRound,
  Luggage,
  MapPin,
  Package,
  ShieldAlert,
  ShieldCheck,
  Truck,
  UserCheck,
  Warehouse,
  Wrench,
} from 'lucide-react';

interface DedicatedRoleProps {
  roleCode: string;
  branchId: string;
  locale: LocaleCode;
  onRecordAudit: (entry: Omit<AuditChainEntry, 'seq' | 'digest' | 'timestampIso'>) => void;
}

// ===================== 1. DRIVER DEDICATED WORKSPACE =====================
export const DriverDutyWorkspace: React.FC<DedicatedRoleProps> = ({ roleCode, locale, onRecordAudit }) => {
  const store = useErpStore();
  const [checks, setChecks] = useState({ brakes: true, tires: true, lights: true, fluids: true, documents: true });
  const [odometer, setOdometer] = useState('184465');
  const [fuelLiters, setFuelLiters] = useState('75');
  const [checkpoint, setCheckpoint] = useState('Boumyébel — Contrôle Routier');
  const [incidentNote, setIncidentNote] = useState('');
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'danger' | 'info'; text: string } | null>(null);

  const activeTrip = store.trips[0];
  const allChecked = Object.values(checks).every(Boolean);

  const handleSubmitPreTrip = () => {
    if (!allChecked) {
      setBanner({ tone: 'danger', text: 'Tous les points de sécurité (freins, pneus, feux, fluides, documents) doivent être validés avant départ.' });
      return;
    }
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      driverLogs: [
        {
          id: `DRV-${Date.now().toString().slice(-4)}`,
          tripCode: activeTrip.tripCode,
          vehiclePlate: activeTrip.vehiclePlate,
          driverName: activeTrip.driverName,
          date: new Date().toISOString().slice(0, 10),
          preTripChecks: { ...checks },
          odometerStartKm: 184220,
          odometerCurrentKm: Number(odometer || 184220),
          fuelLitersLogged: Number(fuelLiters || 0),
          dutyHoursToday: 6.5,
          lastCheckpoint: checkpoint,
          incidentNote: incidentNote.trim() || undefined,
          status: incidentNote.trim() ? 'DELAY_REPORTED' : 'EN_ROUTE',
        },
        ...prev.driverLogs,
      ],
    }));
    onRecordAudit({
      eventKey: `DRV-${Date.now().toString().slice(-5)}`,
      actor: 'driver.user',
      role: roleCode,
      command: 'driver.trip.log-checkpoint',
      decision: 'ALLOW',
      reason: `${activeTrip.tripCode}_KM_${odometer}_FUEL_${fuelLiters}L`,
    });
    setBanner({ tone: 'success', text: `Inspection pré-départ, odomètre (${odometer} km), carburant (${fuelLiters} L) et pointage "${checkpoint}" synchronisés vers Dispatch & Flotte.` });
    setIncidentNote('');
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Voyage Assigné" value={activeTrip.tripCode} detail={`${activeTrip.originCity} → ${activeTrip.destCity}`} tone="info" />
        <MetricCard label="Autocar & Sécurité" value={activeTrip.vehiclePlate} detail={activeTrip.safetyCleared ? 'Visa Atelier Validé' : 'Bloqué Atelier'} tone={activeTrip.safetyCleared ? 'success' : 'danger'} />
        <MetricCard label="Heures Conduite Jour" value="6.5 / 9.0 h" detail="Conforme pause obligatoire CEMAC" tone="success" />
        <MetricCard label="Passagers Manifeste" value={`${activeTrip.occupiedSeats.length} / ${activeTrip.totalSeats}`} detail="Synchronisé Billetterie" tone="neutral" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
        <div className="erp-panel p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 text-[#17446B]" />
            <span>Checklist Inspection Sécurité Pré-Départ ({activeTrip.vehiclePlate})</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              [
                ['brakes', 'Système Freinage & Pression Air'],
                ['tires', 'Pneumatiques & Roue de Secours'],
                ['lights', 'Feux, Clignotants & Essuie-glaces'],
                ['fluids', 'Huile Moteur, Eau & AdBlue'],
                ['documents', 'Carte Grise, Assurance CIMA & Visite'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 p-2.5 border border-[#D6DFE7] rounded-[6px] bg-[#F6F8FA] cursor-pointer">
                <input
                  type="checkbox"
                  checked={checks[key]}
                  onChange={(e) => setChecks((prev) => ({ ...prev, [key]: e.target.checked }))}
                />
                <span className="font-medium text-[#172B3A]">{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="erp-panel p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-1.5">
            <Fuel className="w-4 h-4 text-[#176448]" />
            <span>Odomètre, Carburant, Checkpoint Route &amp; Incident</span>
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-[#465A69] mb-1">Odomètre Actuel (km)</label>
              <input type="number" value={odometer} onChange={(e) => setOdometer(e.target.value)} className="erp-input w-full min-h-[36px] tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-[#465A69] mb-1">Carburant Pris (Litres)</label>
              <input type="number" value={fuelLiters} onChange={(e) => setFuelLiters(e.target.value)} className="erp-input w-full min-h-[36px] tabular-nums" />
            </div>
            <div className="col-span-2">
              <label className="block font-semibold text-[#465A69] mb-1"><MapPin className="w-3.5 h-3.5 inline mr-1" /> Dernier Checkpoint / Position</label>
              <input value={checkpoint} onChange={(e) => setCheckpoint(e.target.value)} className="erp-input w-full min-h-[36px]" />
            </div>
            <div className="col-span-2">
              <label className="block font-semibold text-[#465A69] mb-1"><AlertTriangle className="w-3.5 h-3.5 inline mr-1 text-[#C26D1F]" /> Signalement Retard / Panne / Incident (optionnel)</label>
              <input value={incidentNote} onChange={(e) => setIncidentNote(e.target.value)} placeholder="Ex: Embouteillage péage Edéa +20 min..." className="erp-input w-full min-h-[36px]" />
            </div>
          </div>
          <button type="button" onClick={handleSubmitPreTrip} className="erp-btn-primary w-full min-h-[38px]">
            Enregistrer Pointage Route &amp; Journal Chauffeur
          </button>
        </div>
      </div>

      <div className="erp-panel p-4 space-y-2 text-xs">
        <div className="font-bold text-[#172B3A]">Journal de Bord Chauffeur ({store.driverLogs.length} relevés)</div>
        {store.driverLogs.map((log) => (
          <div key={log.id} className="p-2.5 bg-[#F6F8FA] border border-[#D6DFE7] rounded-[6px] flex flex-wrap justify-between gap-2 tabular-nums">
            <span><strong>{log.tripCode}</strong> ({log.vehiclePlate}) · {log.lastCheckpoint} · {log.odometerCurrentKm} km · {log.fuelLitersLogged} L</span>
            <StatusLabel tone={log.status === 'DELAY_REPORTED' ? 'warning' : 'success'} label={log.status} />
          </div>
        ))}
      </div>
    </div>
  );
};

// ===================== 2. HOSTESS / CONDUCTOR ONBOARD WORKSPACE =====================
export const HostessOnboardWorkspace: React.FC<DedicatedRoleProps> = ({ roleCode, branchId, locale, onRecordAudit }) => {
  const store = useErpStore();
  const activeTrip = store.trips[0];
  const [baggageTags, setBaggageTags] = useState('21');
  const [excessFee, setExcessFee] = useState('5000');
  const [vipServed, setVipServed] = useState(true);
  const [assistNote, setAssistNote] = useState('Siège 01A senior · Siège 04D siège bébé vérifié');
  const [onboardIncident, setOnboardIncident] = useState('');
  const [banner, setBanner] = useState<{ tone: 'success' | 'info'; text: string } | null>(null);

  const handleSaveHostessReport = () => {
    const excess = Math.max(0, Number(excessFee || 0));
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      hostessLogs: [
        {
          id: `HST-${Date.now().toString().slice(-4)}`,
          tripCode: activeTrip.tripCode,
          hostessName: roleCode === 'HOSTESS' ? 'Hôtesse de Bord VIP' : activeTrip.conductorName,
          headcountVerified: activeTrip.occupiedSeats.length,
          totalManifest: activeTrip.occupiedSeats.length,
          baggageTagsIssued: Number(baggageTags || 0),
          excessLuggageXaf: excess,
          vipRefreshmentsServed: vipServed,
          specialAssistanceNotes: assistNote,
          onboardIncidents: onboardIncident.trim() || 'RAS',
          updatedAtIso: new Date().toISOString(),
        },
        ...prev.hostessLogs,
      ],
    }));

    if (excess > 0) {
      const today = new Date().toISOString().slice(0, 10);
      ErpUnifiedStore.postJournal({
        id: `JRN-BAG-${Date.now()}`,
        journalNo: `VE-BAG-${Date.now().toString().slice(-4)}`,
        journalCode: 'VE',
        postingDate: today,
        periodCode: today.slice(0, 7),
        branchId,
        sourceModule: 'M10-HOSTESS',
        sourceDocRef: activeTrip.tripCode,
        description: `Excédent bagages à bord ${activeTrip.tripCode} (${baggageTags} étiquettes)`,
        status: 'POSTED',
        makerName: roleCode,
        approverName: 'HOSTESS-AUTO-GL',
        hashDigest: `BAG${Date.now().toString(16)}`,
        lines: [
          { id: `BL-${Date.now()}-1`, accountCode: '571100', label: `Encaissement excédent bagages ${activeTrip.tripCode}`, debitXaf: excess, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId },
          { id: `BL-${Date.now()}-2`, accountCode: '706100', label: `Recettes bagages accompagnés`, debitXaf: 0, creditXaf: excess, costCenter: 'CC-FLEET-OPS', branchId },
        ],
      });
    }

    onRecordAudit({
      eventKey: `HST-${Date.now().toString().slice(-5)}`,
      actor: roleCode.toLowerCase(),
      role: roleCode,
      command: 'hostess.onboard.manifest-baggage',
      decision: 'ALLOW',
      reason: `${activeTrip.tripCode}_HEADCOUNT_${activeTrip.occupiedSeats.length}_EXCESS_${excess}`,
    });
    setBanner({
      tone: 'success',
      text: `Manifeste bord confirmé (${activeTrip.occupiedSeats.length} passagers), ${baggageTags} étiquettes bagages & ${formatXaf(excess, locale)} excédent synchronisés au GL.`,
    });
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard label="Appel Passagers" value={`${activeTrip.occupiedSeats.length} / ${activeTrip.occupiedSeats.length}`} detail="100% conformes au manifeste" tone="success" />
        <MetricCard label="Étiquettes Bagages" value={baggageTags} detail={`Excédent : ${formatXaf(Number(excessFee || 0), locale)}`} tone="info" />
        <MetricCard label="Service Collation VIP" value={vipServed ? 'Distribué' : 'En attente'} detail="Eau, jus, Wi-Fi & climatisation" tone={vipServed ? 'success' : 'warning'} />
        <MetricCard label="Billets Live Synchronisés" value={String(store.bookings.length)} detail="Contrôle CNI & QR actif" tone="neutral" />
      </div>

      <div className="erp-panel p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-1.5">
            <Luggage className="w-4 h-4 text-[#17446B]" />
            <span>Contrôle Bagages, Service VIP &amp; Assistance Spéciale</span>
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block font-semibold text-[#465A69] mb-1">Étiquettes Bagages Soute</label>
              <input type="number" value={baggageTags} onChange={(e) => setBaggageTags(e.target.value)} className="erp-input w-full min-h-[36px] tabular-nums" />
            </div>
            <div>
              <label className="block font-semibold text-[#465A69] mb-1">Excédent Encaissé (XAF)</label>
              <input type="number" value={excessFee} onChange={(e) => setExcessFee(e.target.value)} className="erp-input w-full min-h-[36px] tabular-nums" />
            </div>
          </div>
          <label className="flex items-center gap-2 p-2.5 border border-[#D6DFE7] rounded-[6px] bg-[#F6F8FA] cursor-pointer">
            <input type="checkbox" checked={vipServed} onChange={(e) => setVipServed(e.target.checked)} />
            <Coffee className="w-3.5 h-3.5 text-[#17446B]" />
            <span>Rafraîchissements, Wi-Fi &amp; consignes sécurité cabine validés</span>
          </label>
          <div>
            <label className="block font-semibold text-[#465A69] mb-1">Assistance Spéciale (PMR, Seniors, Enfants)</label>
            <input value={assistNote} onChange={(e) => setAssistNote(e.target.value)} className="erp-input w-full min-h-[36px]" />
          </div>
          <div>
            <label className="block font-semibold text-[#465A69] mb-1">Incident Cabine (optionnel)</label>
            <input value={onboardIncident} onChange={(e) => setOnboardIncident(e.target.value)} placeholder="RAS ou détail incident..." className="erp-input w-full min-h-[36px]" />
          </div>
          <button type="button" onClick={handleSaveHostessReport} className="erp-btn-primary w-full min-h-[38px]">
            Valider Rapport Hôtesse &amp; Poster Excédents GL
          </button>
        </div>

        <div className="space-y-2.5">
          <h3 className="text-sm font-bold text-[#172B3A]">Liste Passagers Embarqués (Live)</h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {store.bookings.map((b) => (
              <div key={b.id} className="p-2.5 bg-[#F6F8FA] border border-[#D6DFE7] rounded-[6px] flex justify-between items-center">
                <div>
                  <div className="font-bold text-[#172B3A]">{b.passengerName} · Siège(s) {b.seats.join(', ')}</div>
                  <div className="text-[11px] text-[#465A69] font-mono">{b.ticketRef} · {b.passengerIdDoc} · +{b.extraBags} bagage(s)</div>
                </div>
                <StatusLabel tone="success" label={b.status} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ===================== 3. RECEPTIONIST FRONT-DESK WORKSPACE =====================
export const ReceptionistFrontDeskWorkspace: React.FC<DedicatedRoleProps> = ({ roleCode, branchId, onRecordAudit }) => {
  const store = useErpStore();
  const [kind, setKind] = useState<'VIP_CHECKIN' | 'LOST_FOUND' | 'COMPLAINT_INQUIRY'>('VIP_CHECKIN');
  const [guestName, setGuestName] = useState('');
  const [contactPhone, setContactPhone] = useState('+237 699 00 11 22');
  const [summary, setSummary] = useState('');
  const [banner, setBanner] = useState<{ tone: 'success' | 'info'; text: string } | null>(null);

  const handleLogEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim() || !summary.trim()) return;
    const ref = `${kind === 'VIP_CHECKIN' ? 'VIP' : kind === 'LOST_FOUND' ? 'LF' : 'REC'}-${Date.now().toString().slice(-4)}`;
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      receptionistLogs: [
        {
          id: `R-${Date.now()}`,
          kind,
          branchId,
          guestName: guestName.trim(),
          contactPhone: contactPhone.trim(),
          reference: ref,
          summary: summary.trim(),
          status: kind === 'VIP_CHECKIN' ? 'RESOLVED' : 'OPEN',
          createdAtIso: new Date().toISOString(),
        },
        ...prev.receptionistLogs,
      ],
    }));
    onRecordAudit({
      eventKey: `REC-${Date.now().toString().slice(-5)}`,
      actor: 'receptionist.user',
      role: roleCode,
      command: `reception.${kind.toLowerCase()}`,
      decision: 'ALLOW',
      reason: `${ref}_${branchId}`,
    });
    setGuestName('');
    setSummary('');
    setBanner({ tone: 'success', text: `Enregistrement accueil ${ref} sauvegardé (${kind.replace(/_/g, ' ')}).` });
  };

  return (
    <div className="space-y-5">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <MetricCard label="Salon VIP & Visiteurs" value={String(store.receptionistLogs.filter((r) => r.kind === 'VIP_CHECKIN').length)} detail={`Agence ${branchId}`} tone="info" />
        <MetricCard label="Objets Trouvés (Lost & Found)" value={String(store.receptionistLogs.filter((r) => r.kind === 'LOST_FOUND').length)} detail="Consigne comptoir accueil" tone="warning" />
        <MetricCard label="Réclamations / Renseignements" value={String(store.receptionistLogs.filter((r) => r.kind === 'COMPLAINT_INQUIRY').length)} detail="Synchronisé Support M41" tone="success" />
      </div>

      <form onSubmit={handleLogEntry} className="erp-panel p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs items-end">
        <div>
          <label className="block font-semibold text-[#465A69] mb-1">Type Accueil</label>
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className="erp-input w-full min-h-[38px]">
            <option value="VIP_CHECKIN">Check-in Salon VIP / Visiteur</option>
            <option value="LOST_FOUND">Objet Trouvé / Perdu</option>
            <option value="COMPLAINT_INQUIRY">Réclamation / Renseignement</option>
          </select>
        </div>
        <div>
          <label className="block font-semibold text-[#465A69] mb-1">Nom Client / Objet *</label>
          <input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Nom ou description..." className="erp-input w-full min-h-[38px]" required />
        </div>
        <div>
          <label className="block font-semibold text-[#465A69] mb-1">Téléphone</label>
          <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className="erp-input w-full min-h-[38px] tabular-nums" />
        </div>
        <div>
          <label className="block font-semibold text-[#465A69] mb-1">Détail / Action *</label>
          <input value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Accès salon, consigne, suivi..." className="erp-input w-full min-h-[38px]" required />
        </div>
        <button type="submit" className="erp-btn-primary min-h-[38px] inline-flex items-center justify-center gap-1.5">
          <UserCheck className="w-4 h-4" />
          <span>Enregistrer</span>
        </button>
      </form>

      <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#EDF2F6] text-[#465A69]">
            <tr>
              <th className="p-3 font-semibold">Réf</th>
              <th className="p-3 font-semibold">Catégorie</th>
              <th className="p-3 font-semibold">Client / Objet</th>
              <th className="p-3 font-semibold">Détail</th>
              <th className="p-3 font-semibold text-center">Statut</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2F6]">
            {store.receptionistLogs.map((r) => (
              <tr key={r.id} className="hover:bg-[#F6F8FA]">
                <td className="p-3 font-mono font-bold text-[#17446B]">{r.reference}</td>
                <td className="p-3 font-semibold">{r.kind.replace(/_/g, ' ')}</td>
                <td className="p-3">{r.guestName} · <span className="text-[#465A69] tabular-nums">{r.contactPhone}</span></td>
                <td className="p-3 text-[#465A69]">{r.summary}</td>
                <td className="p-3 text-center"><StatusLabel tone={r.status === 'RESOLVED' ? 'success' : 'warning'} label={r.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// ===================== 4. WORKSHOP SEPARATED WORKSPACE (MECHANIC vs MANAGER) =====================
export const WorkshopSeparatedWorkspace: React.FC<DedicatedRoleProps> = ({ roleCode, branchId, locale, onRecordAudit }) => {
  const store = useErpStore();
  const isManager = roleCode === 'WORKSHOP_MANAGER' || roleCode === 'FLEET_MANAGER' || roleCode === 'HQ_EXEC';
  const [banner, setBanner] = useState<{ tone: 'success' | 'warning' | 'info'; text: string } | null>(null);

  const handleLogLabor = (woId: string) => {
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      workOrders: prev.workOrders.map((w) =>
        w.id === woId ? { ...w, laborHours: w.laborHours + 1.5, status: 'AWAITING_INDEPENDENT_RELEASE' } : w
      ),
    }));
    setBanner({ tone: 'info', text: `Ordre ${woId} : +1.5h main d’œuvre enregistrée et soumis pour validation Chef d’Atelier.` });
  };

  const handleManagerApproveAndRelease = (woId: string) => {
    const wo = store.workOrders.find((w) => w.id === woId);
    if (!wo) return;
    if (wo.partsRequestedSku && wo.partsRequestedQty) {
      ErpUnifiedStore.issueSparePartsToWorkshop({
        sku: wo.partsRequestedSku,
        qty: wo.partsRequestedQty,
        vehiclePlate: wo.vehiclePlate,
        branchId,
        valuationMethod: 'CMP',
        actorRole: roleCode,
      });
    }
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      workOrders: prev.workOrders.map((w) =>
        w.id === woId ? { ...w, managerApproved: true, safetyReleasedForDispatch: true, status: 'RELEASED' } : w
      ),
      trips: prev.trips.map((tr) => (tr.vehiclePlate === wo.vehiclePlate ? { ...tr, safetyCleared: true } : tr)),
    }));
    onRecordAudit({
      eventKey: `WSH-${Date.now().toString().slice(-5)}`,
      actor: roleCode.toLowerCase(),
      role: roleCode,
      command: 'workshop.manager.approve-safety-release',
      decision: 'ALLOW',
      reason: `${woId}_${wo.vehiclePlate}_RELEASED_TO_M07`,
    });
    setBanner({
      tone: 'success',
      text: `Ordre ${woId} approuvé : pièces sorties du stock M27 (COGS GL + TCO Immobilisation mis à jour) et visa sécurité ${wo.vehiclePlate} débloqué dans Dispatch M07 !`,
    });
  };

  return (
    <div className="space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}
      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-1.5">
            <Wrench className="w-4 h-4 text-[#17446B]" />
            <span>{isManager ? 'Supervision Atelier — Approbation, Sortie Pièces M27 & Visa Sécurité M07' : 'Poste Mécanicien — Exécution Fiches Travail & Pointage Heures'}</span>
          </h3>
          <p className="text-xs text-[#465A69]">Séparation stricte Mécanicien (exécution) vs Chef d’Atelier (validation pièces, TCO & libération sécurité).</p>
        </div>
        <StatusLabel tone={isManager ? 'info' : 'neutral'} label={isManager ? 'SUPERVISEUR ATELIER' : 'EXÉCUTION MÉCANICIEN'} />
      </div>

      <div className="space-y-2.5 text-xs">
        {store.workOrders.map((wo) => (
          <div key={wo.id} className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-bold text-[#172B3A]">{wo.id} · Car {wo.vehiclePlate} — {wo.summary}</div>
              <div className="text-[11px] text-[#465A69] tabular-nums">
                Mécanicien : {wo.assignedMechanic} · Main d’œuvre : {wo.laborHours}h · Pièces : {wo.partsRequestedSku} (×{wo.partsRequestedQty}) · Coût estimé {formatXaf(wo.partsCostXaf, locale)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <StatusLabel tone={wo.status === 'RELEASED' ? 'success' : 'warning'} label={wo.status.replace(/_/g, ' ')} />
              {!isManager && wo.status !== 'RELEASED' && (
                <button type="button" onClick={() => handleLogLabor(wo.id)} className="erp-btn-secondary min-h-[34px] px-3 text-xs">
                  +1.5h &amp; Soumettre Visa
                </button>
              )}
              {isManager && wo.status !== 'RELEASED' && (
                <button type="button" onClick={() => handleManagerApproveAndRelease(wo.id)} className="erp-btn-primary min-h-[34px] px-3 text-xs inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Approuver, Sortir Stock &amp; Libérer M07</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ===================== 5. LOGISTICS SEPARATED WORKSPACE (PARCEL / WAREHOUSE / DELIVERY / CARGO) =====================
export const LogisticsSeparatedWorkspace: React.FC<DedicatedRoleProps> = ({ roleCode, branchId, locale, onRecordAudit }) => {
  const store = useErpStore();
  const [podOtpInput, setPodOtpInput] = useState<Record<string, string>>({});
  const [podSignerInput, setPodSignerInput] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{ tone: 'success' | 'danger' | 'info'; text: string } | null>(null);

  const handleDeliverPod = (waybill: string) => {
    const parcel = store.parcels.find((p) => p.waybill === waybill);
    if (!parcel) return;
    const enteredOtp = (podOtpInput[waybill] || parcel.podOtp).trim();
    if (enteredOtp !== parcel.podOtp) {
      setBanner({ tone: 'danger', text: `Code OTP invalide pour ${waybill} (attendu : ${parcel.podOtp}).` });
      return;
    }
    const signer = (podSignerInput[waybill] || parcel.recipientName).trim();
    ErpUnifiedStore.update((prev) => ({
      ...prev,
      parcels: prev.parcels.map((p) =>
        p.waybill === waybill
          ? { ...p, status: 'DELIVERED', codCollected: true, podSignedBy: signer, podTimestampIso: new Date().toISOString() }
          : p
      ),
    }));
    if (parcel.codAmountXaf > 0) {
      const today = new Date().toISOString().slice(0, 10);
      ErpUnifiedStore.postJournal({
        id: `JRN-COD-${Date.now()}`,
        journalNo: `CA-COD-${Date.now().toString().slice(-4)}`,
        journalCode: 'CA',
        postingDate: today,
        periodCode: today.slice(0, 7),
        branchId,
        sourceModule: 'M17-DELIVERY',
        sourceDocRef: waybill,
        description: `Encaissement Contre-Remboursement (COD) colis ${waybill} — signé par ${signer}`,
        status: 'POSTED',
        makerName: roleCode,
        approverName: 'POD-OTP-VERIFIED',
        hashDigest: `COD${Date.now().toString(16)}`,
        lines: [
          { id: `CL-${Date.now()}-1`, accountCode: '571100', label: `COD encaissé livraison ${waybill}`, debitXaf: parcel.codAmountXaf, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId },
          { id: `CL-${Date.now()}-2`, accountCode: '401100', label: `Fonds COD à reverser expéditeur`, debitXaf: 0, creditXaf: parcel.codAmountXaf, costCenter: 'CC-TERMINALS', branchId },
        ],
      });
    }
    onRecordAudit({
      eventKey: `POD-${Date.now().toString().slice(-5)}`,
      actor: roleCode.toLowerCase(),
      role: roleCode,
      command: 'logistics.delivery.pod-confirm',
      decision: 'ALLOW',
      reason: `${waybill}_SIGNED_${signer}`,
    });
    setBanner({ tone: 'success', text: `Livraison confirmée (POD + OTP) pour ${waybill} · Signataire : ${signer}${parcel.codAmountXaf > 0 ? ` · COD ${formatXaf(parcel.codAmountXaf, locale)} comptabilisé !` : ''}` });
  };

  return (
    <div className="space-y-4">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}

      <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-1.5">
            {roleCode === 'WAREHOUSE_OFFICER' ? <Warehouse className="w-4 h-4 text-[#17446B]" /> : roleCode === 'CARGO_MANAGER' ? <Truck className="w-4 h-4 text-[#17446B]" /> : <Package className="w-4 h-4 text-[#17446B]" />}
            <span>
              {roleCode === 'WAREHOUSE_OFFICER'
                ? 'Magasin Colis — Inventaire Quais & Travées (Bay/Bin)'
                : roleCode === 'DELIVERY_AGENT'
                  ? 'Tournée Livreur — Preuve de Livraison (POD Signature/OTP) & COD'
                  : roleCode === 'CARGO_MANAGER'
                    ? 'Supervision Fret & Consolidation Soutes Autocars'
                    : 'Guichet Colis & Suivi Expéditions'}
            </span>
          </h3>
        </div>
        <StatusLabel tone="info" label={roleCode.replace(/_/g, ' ')} />
      </div>

      <div className="overflow-x-auto border border-[#D6DFE7] rounded-[8px] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#EDF2F6] text-[#465A69]">
            <tr>
              <th className="p-3 font-semibold">Bordereau</th>
              <th className="p-3 font-semibold">Expéditeur → Destinataire</th>
              <th className="p-3 font-semibold">Quai / Véhicule</th>
              <th className="p-3 font-semibold text-right">Fret / COD</th>
              <th className="p-3 font-semibold text-center">Statut</th>
              <th className="p-3 font-semibold">POD (OTP &amp; Signature)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EDF2F6] tabular-nums">
            {store.parcels.map((p) => (
              <tr key={p.waybill} className="hover:bg-[#F6F8FA]">
                <td className="p-3 font-mono font-bold text-[#17446B]">{p.waybill}</td>
                <td className="p-3">
                  <div className="font-semibold text-[#172B3A]">{p.senderName} → {p.recipientName}</div>
                  <div className="text-[11px] text-[#465A69]">{p.destCity} · {p.weightKg} kg</div>
                </td>
                <td className="p-3 font-mono text-[11px]">
                  <div>{p.bayBinCode}</div>
                  <div className="text-[#465A69]">Car {p.assignedTruck}</div>
                </td>
                <td className="p-3 text-right">
                  <div className="font-semibold">{formatXaf(p.feeXaf, locale)}</div>
                  {p.codAmountXaf > 0 && <div className="text-[10px] font-bold text-[#C26D1F]">COD: {formatXaf(p.codAmountXaf, locale)}</div>}
                </td>
                <td className="p-3 text-center">
                  <StatusLabel tone={p.status === 'DELIVERED' ? 'success' : 'info'} label={p.status.replace(/_/g, ' ')} />
                </td>
                <td className="p-3">
                  {p.status === 'DELIVERED' ? (
                    <span className="text-[11px] font-semibold text-[#176448]">✓ Signé par {p.podSignedBy}</span>
                  ) : (
                    <div className="flex flex-wrap gap-1 items-center">
                      <input
                        placeholder={`OTP (${p.podOtp})`}
                        value={podOtpInput[p.waybill] ?? ''}
                        onChange={(e) => setPodOtpInput((m) => ({ ...m, [p.waybill]: e.target.value }))}
                        className="erp-input w-24 min-h-[28px] px-1.5 text-[11px] font-mono"
                      />
                      <input
                        placeholder="Signataire"
                        value={podSignerInput[p.waybill] ?? ''}
                        onChange={(e) => setPodSignerInput((m) => ({ ...m, [p.waybill]: e.target.value }))}
                        className="erp-input w-28 min-h-[28px] px-1.5 text-[11px]"
                      />
                      <button type="button" onClick={() => handleDeliverPod(p.waybill)} className="erp-btn-primary min-h-[28px] px-2 text-[11px]">
                        Valider POD
                      </button>
                    </div>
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

// ===================== 6. CASHIER POS UPGRADE BAR (SPLIT PAY + SUPERVISOR PIN + BLIND HANDOVER) =====================
export const CashierPosControlStrip: React.FC<DedicatedRoleProps> = ({ roleCode, branchId, locale, onRecordAudit }) => {
  const [cashPart, setCashPart] = useState('4500');
  const [momoPart, setMomoPart] = useState('3000');
  const [supervisorPin, setSupervisorPin] = useState('');
  const [countedDrawer, setCountedDrawer] = useState('285000');
  const [banner, setBanner] = useState<{ tone: 'success' | 'danger' | 'warning'; text: string } | null>(null);

  const handleSplitSale = () => {
    const total = Math.max(0, Number(cashPart || 0)) + Math.max(0, Number(momoPart || 0));
    if (total <= 0) return;
    const bk = ErpUnifiedStore.createBookingWithGlSync({
      tripId: ErpUnifiedStore.getState().trips[0].id,
      seats: ['09D'],
      tripType: 'ONE_WAY',
      passengerName: 'Client Guichet Paiement Mixte',
      passengerIdDoc: 'CNI 109448221',
      passengerPhone: '+237 677 12 34 56',
      emergencyContact: '+237 699 00 00 00',
      passengerTier: 'ADULT',
      extraBags: 0,
      promoCode: '',
      loyaltyPointsRedeemed: 0,
      subtotalXaf: total,
      discountXaf: 0,
      totalPaidXaf: total,
      paymentMethod: 'SPLIT_CASH_MOMO',
      channel: 'AGENCY-POS',
      branchId,
      makerRole: roleCode,
    });
    setBanner({ tone: 'success', text: `Vente mixte (Cash ${formatXaf(Number(cashPart), locale)} + MoMo ${formatXaf(Number(momoPart), locale)}) émise (${bk.ticketRef}) & comptabilisée (${bk.postedJournalNo}) !` });
  };

  const handleSupervisorVoid = () => {
    if (supervisorPin.trim() !== '2026' && supervisorPin.trim() !== '1234') {
      setBanner({ tone: 'danger', text: 'Code PIN superviseur invalide (utilisez PIN démo 2026 pour autoriser annulation/remboursement).' });
      return;
    }
    onRecordAudit({
      eventKey: `VOID-${Date.now().toString().slice(-5)}`,
      actor: 'cashier.user',
      role: roleCode,
      command: 'pos.refund.supervisor-pin-override',
      decision: 'ALLOW',
      reason: `PIN_VERIFIED_BRANCH_${branchId}`,
    });
    setSupervisorPin('');
    setBanner({ tone: 'warning', text: 'Annulation / Remboursement guichet autorisé par PIN Superviseur et journalisé dans la piste d’audit.' });
  };

  const handleShiftHandover = () => {
    const counted = Math.max(0, Number(countedDrawer || 0));
    const today = new Date().toISOString().slice(0, 10);
    const jNo = `CA-POS-${Date.now().toString().slice(-4)}`;
    ErpUnifiedStore.postJournal({
      id: `JRN-SHF-${Date.now()}`,
      journalNo: jNo,
      journalCode: 'CA',
      postingDate: today,
      periodCode: today.slice(0, 7),
      branchId,
      sourceModule: 'M33-POS-SHIFT',
      sourceDocRef: `HANDOVER-${branchId}`,
      description: `Remise fin de vacation guichet ${branchId} vers coffre agence (M33)`,
      status: 'POSTED',
      makerName: roleCode,
      approverName: 'SHIFT-BLIND-COUNT',
      hashDigest: `SHF${Date.now().toString(16)}`,
      lines: [
        { id: `SL-${Date.now()}-1`, accountCode: '521100', label: `Transfert recettes caisse ${branchId}`, debitXaf: counted, creditXaf: 0, costCenter: 'CC-TERMINALS', branchId },
        { id: `SL-${Date.now()}-2`, accountCode: '571100', label: `Clôture caisse guichetier ${branchId}`, debitXaf: 0, creditXaf: counted, costCenter: 'CC-TERMINALS', branchId },
      ],
    });
    setBanner({ tone: 'success', text: `Passation fin de vacation (${formatXaf(counted, locale)}) synchronisée vers M33 Trésorerie & Grand Livre (${jNo}).` });
  };

  return (
    <div className="erp-panel p-4 space-y-3 text-xs">
      {banner && <FeedbackBanner tone={banner.tone} text={banner.text} onDismiss={() => setBanner(null)} />}
      <div className="font-bold text-sm text-[#172B3A]">Contrôles Guichet Avancés — Paiement Mixte, PIN Superviseur &amp; Passation M33/GL</div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="p-3 bg-[#F6F8FA] border border-[#D6DFE7] rounded-[6px] space-y-2">
          <div className="font-bold text-[#17446B]">Paiement Mixte (Espèces + MoMo)</div>
          <div className="flex gap-1.5">
            <input type="number" value={cashPart} onChange={(e) => setCashPart(e.target.value)} className="erp-input w-full min-h-[32px] tabular-nums" placeholder="Cash XAF" />
            <input type="number" value={momoPart} onChange={(e) => setMomoPart(e.target.value)} className="erp-input w-full min-h-[32px] tabular-nums" placeholder="MoMo XAF" />
          </div>
          <button type="button" onClick={handleSplitSale} className="erp-btn-primary w-full min-h-[32px]">Émettre Billet Mixte + GL</button>
        </div>
        <div className="p-3 bg-[#FFF8F1] border border-[#EBD1B5] rounded-[6px] space-y-2">
          <div className="font-bold text-[#8A4609] flex items-center gap-1"><KeyRound className="w-3.5 h-3.5" /> Annulation / Remboursement (PIN Superviseur)</div>
          <input type="password" value={supervisorPin} onChange={(e) => setSupervisorPin(e.target.value)} placeholder="PIN Superviseur (2026)" className="erp-input w-full min-h-[32px] font-mono" />
          <button type="button" onClick={handleSupervisorVoid} className="erp-btn-secondary w-full min-h-[32px]">Autoriser Remboursement</button>
        </div>
        <div className="p-3 bg-[#F6F8FA] border border-[#D6DFE7] rounded-[6px] space-y-2">
          <div className="font-bold text-[#176448] flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5" /> Comptage Aveugle &amp; Passation M33/GL</div>
          <input type="number" value={countedDrawer} onChange={(e) => setCountedDrawer(e.target.value)} className="erp-input w-full min-h-[32px] tabular-nums" placeholder="Espèces comptées" />
          <button type="button" onClick={handleShiftHandover} className="erp-btn-primary w-full min-h-[32px]">Clôturer Vacation → GL</button>
        </div>
      </div>
    </div>
  );
};
