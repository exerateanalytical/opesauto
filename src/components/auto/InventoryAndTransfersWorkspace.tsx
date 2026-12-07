import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Truck,
  PackageCheck,
  AlertTriangle,
  ClipboardCheck,
  RefreshCw,
  Search,
  X,
  Layers,
  Download,
  History,
  QrCode,
  BarChart3,
  Printer,
  Plus,
} from 'lucide-react';
import {
  AutoPart,
  OpesAutoEngine,
  StockCountRecord,
  StockTransferRecord,
  availableQty,
  physicalOnHandQty,
  useOpesAutoState,
} from '../../store/OpesAutoEngine';
import { AutoRoleCode, getAutoRoleProfile } from '../../data/opesAutoModules';
import { LocaleCode, formatDoualaDateTime, formatXaf, t } from '../../i18n/translations';
import {
  EmptyState,
  FeedbackBanner,
  JourneyStepper,
  QuickPopupModal,
  SlideOverDrawer,
  StatusLabel,
} from '../ui/SharedPrimitives';
import { DocumentTemplatePayload } from '../documents/DocumentTemplateModal';
import { exportStatementCsv } from '../../utils/documentExporters';
import { InventoryQrScannerModal } from './InventoryQrScannerModal';
import { SparePartQrLabelGenerator } from './SparePartQrLabelGenerator';
import { InventoryAuditWorkspace } from './InventoryAuditWorkspace';
import { ALERT_ELIGIBLE_ROLES, CriticalLowStockAlertsPanel } from './CriticalLowStockAlertsPanel';
import { InventoryOverviewAnalytics } from './InventoryOverviewAnalytics';

interface InventoryAndTransfersWorkspaceProps {
  activeSection: 'INVENTORY' | 'TRANSFERS' | 'DISPATCH' | 'STOCKTAKE' | 'REPLENISHMENT';
  role: AutoRoleCode;
  locale: LocaleCode;
  isOffline: boolean;
  onOpenDocument?: (doc: DocumentTemplatePayload) => void;
}

export const InventoryAndTransfersWorkspace: React.FC<InventoryAndTransfersWorkspaceProps> = ({
  activeSection,
  role,
  locale,
  isOffline,
  onOpenDocument,
}) => {
  const state = useOpesAutoState();
  const profile = getAutoRoleProfile(role);
  const fr = locale === 'fr-CM';

  const activeBranch = useMemo(
    () => OpesAutoEngine.getActiveBranch(),
    [state.branches, state.activeBranchId]
  );
  const branchLocations = useMemo(
    () => OpesAutoEngine.getLocationsForBranch(state.activeBranchId),
    [state.locations, state.activeBranchId]
  );
  const branchLocCodeSet = useMemo(
    () => new Set(branchLocations.map((l) => l.code)),
    [branchLocations]
  );

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger' | 'warning' | 'info'; text: string } | null>(null);
  const [selectedLoc, setSelectedLoc] = useState<string>(() => {
    if (profile.defaultLocationCode && branchLocations.some((l) => l.code === profile.defaultLocationCode)) {
      return profile.defaultLocationCode;
    }
    return branchLocations[0]?.code || 'WH1';
  });
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryCategory, setInventoryCategory] = useState('ALL');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showInventoryOverview, setShowInventoryOverview] = useState(false);
  const [stocktakeTab, setStocktakeTab] = useState<'AUDIT' | 'BLIND_SINGLE'>('AUDIT');
  const [selectedTransfer, setSelectedTransfer] = useState<StockTransferRecord | null>(null);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [receiptModalTrf, setReceiptModalTrf] = useState<StockTransferRecord | null>(null);
  const [modalGoodQty, setModalGoodQty] = useState('0');
  const [modalDamagedQty, setModalDamagedQty] = useState('0');
  const [modalMissingQty, setModalMissingQty] = useState('0');
  const [modalEvidenceNote, setModalEvidenceNote] = useState('');
  const [showBlindCountModal, setShowBlindCountModal] = useState(false);

  const selectedLocationMeta = useMemo(
    () => branchLocations.find((l) => l.code === selectedLoc) || state.locations.find((l) => l.code === selectedLoc),
    [branchLocations, state.locations, selectedLoc]
  );

  const getLowStockThreshold = (minStock: number): number =>
    selectedLocationMeta?.type === 'WAREHOUSE' ? Math.round(minStock * 1.5) : minStock;

  const inventoryCategories = useMemo(() => {
    const unique = Array.from(new Set(state.parts.map((p) => p.category))).sort((a, b) => a.localeCompare(b));
    return ['ALL', ...unique];
  }, [state.parts]);

  const inventoryRows = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    return state.parts
      .filter((part) => {
        if (inventoryCategory !== 'ALL' && part.category !== inventoryCategory) {
          return false;
        }
        if (!q) return true;
        return (
          part.sku.toLowerCase().includes(q) ||
          part.nameFr.toLowerCase().includes(q) ||
          part.nameEn.toLowerCase().includes(q) ||
          part.category.toLowerCase().includes(q) ||
          part.oemRef.toLowerCase().includes(q) ||
          part.manufacturerRef.toLowerCase().includes(q) ||
          part.barcode.toLowerCase().includes(q) ||
          part.brand.toLowerCase().includes(q)
        );
      })
      .map((part) => {
        const balance = OpesAutoEngine.getBalance(selectedLoc, part.sku);
        const quantityOnHand = physicalOnHandQty(balance);
        const available = availableQty(balance);
        const threshold = getLowStockThreshold(part.minStock);
        const isOutOfStock = quantityOnHand === 0;
        const isLowStock = quantityOnHand < threshold;
        return {
          part,
          balance,
          quantityOnHand,
          available,
          threshold,
          isOutOfStock,
          isLowStock,
        };
      });
  }, [state.parts, state.balances, selectedLoc, selectedLocationMeta, inventorySearch, inventoryCategory]);

  const lowStockCount = useMemo(
    () => inventoryRows.filter((row) => row.isLowStock).length,
    [inventoryRows]
  );

  const filteredInventoryRows = useMemo(
    () => (lowStockOnly ? inventoryRows.filter((row) => row.isLowStock) : inventoryRows),
    [inventoryRows, lowStockOnly]
  );

  const visibleInventoryRows = filteredInventoryRows.slice(0, 50);
  const hasActiveInventoryFilter =
    inventorySearch.trim().length > 0 || inventoryCategory !== 'ALL' || lowStockOnly;

  // Batch update state for M05 Inventory view
  const [selectedSkus, setSelectedSkus] = useState<string[]>([]);
  const [batchAction, setBatchAction] = useState<'CATEGORY' | 'WAREHOUSE'>('CATEGORY');
  const [batchCategory, setBatchCategory] = useState<string>('Freinage');
  const [batchCustomCategory, setBatchCustomCategory] = useState<string>('');
  const [batchDestLoc, setBatchDestLoc] = useState<string>('WH2');
  const [batchQtyMode, setBatchQtyMode] = useState<'ALL_AVAILABLE' | 'FIXED'>('FIXED');
  const [batchFixedQty, setBatchFixedQty] = useState<string>('5');
  const [batchReason, setBatchReason] = useState<string>('Réaffectation groupée d’entrepôt');
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const availableDestinationLocations = useMemo(
    () => state.locations.filter((l) => l.code !== selectedLoc),
    [state.locations, selectedLoc]
  );

  useEffect(() => {
    if (availableDestinationLocations.length > 0 && !availableDestinationLocations.some((l) => l.code === batchDestLoc)) {
      setBatchDestLoc(availableDestinationLocations[0].code);
    }
  }, [availableDestinationLocations, batchDestLoc]);

  useEffect(() => {
    const firstCategory = inventoryCategories.find((cat) => cat !== 'ALL');
    if (firstCategory && batchCategory !== '__CUSTOM__' && !inventoryCategories.includes(batchCategory)) {
      setBatchCategory(firstCategory);
    }
  }, [inventoryCategories, batchCategory]);

  const selectedSkuSet = useMemo(() => new Set(selectedSkus), [selectedSkus]);
  const visibleSkus = useMemo(() => visibleInventoryRows.map((row) => row.part.sku), [visibleInventoryRows]);
  const selectedVisibleCount = useMemo(
    () => visibleSkus.filter((sku) => selectedSkuSet.has(sku)).length,
    [visibleSkus, selectedSkuSet]
  );
  const allVisibleSelected = visibleSkus.length > 0 && selectedVisibleCount === visibleSkus.length;
  const someVisibleSelected = selectedVisibleCount > 0 && selectedVisibleCount < visibleSkus.length;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSkuSelection = (sku: string) => {
    setSelectedSkus((prev) => (prev.includes(sku) ? prev.filter((item) => item !== sku) : [...prev, sku]));
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleSkus);
      setSelectedSkus((prev) => prev.filter((sku) => !visibleSet.has(sku)));
    } else {
      setSelectedSkus((prev) => Array.from(new Set([...prev, ...visibleSkus])));
    }
  };

  const handleBatchUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedSkus.length === 0) return;

    if (batchAction === 'CATEGORY') {
      const targetCategory = batchCategory === '__CUSTOM__' ? batchCustomCategory.trim() : batchCategory;
      const res = OpesAutoEngine.batchUpdatePartCategories({
        role,
        isOffline,
        skus: selectedSkus,
        targetCategory,
      });
      setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
      if (res.ok) {
        setSelectedSkus([]);
        setBatchCustomCategory('');
      }
      return;
    }

    const res = OpesAutoEngine.batchRelocateStockToLocation({
      role,
      isOffline,
      sourceLocationCode: selectedLoc,
      destinationLocationCode: batchDestLoc,
      skus: selectedSkus,
      quantityMode: batchQtyMode,
      fixedQty: batchQtyMode === 'FIXED' ? Number(batchFixedQty) : undefined,
      reason: batchReason,
    });
    setFeedback({
      tone: res.ok ? (res.data && res.data.skippedSkus.length > 0 ? 'warning' : 'success') : 'danger',
      text: res.message,
    });
    if (res.ok) {
      setSelectedSkus([]);
    }
  };

  // Stock Movement History modal state, Inventory Details / QR drawer state & QR Scanner modal state
  const [historyPart, setHistoryPart] = useState<AutoPart | null>(null);
  const [historyScope, setHistoryScope] = useState<'LOCATION' | 'ALL'>('LOCATION');
  const [detailPart, setDetailPart] = useState<AutoPart | null>(null);
  const [qrScannerOpen, setQrScannerOpen] = useState(false);

  const sampleQrSkus = useMemo(
    () =>
      state.parts.slice(0, 6).map((p) => ({
        sku: p.sku,
        label: fr ? p.nameFr : p.nameEn,
      })),
    [state.parts, fr]
  );

  const handleQrCodeScanned = (scannedCode: string) => {
    const normalized = scannedCode.trim().toLowerCase();
    const matchedPart = state.parts.find(
      (p) =>
        p.sku.toLowerCase() === normalized ||
        p.barcode.toLowerCase() === normalized ||
        p.oemRef.toLowerCase() === normalized ||
        p.manufacturerRef.toLowerCase() === normalized
    );

    setQrScannerOpen(false);
    setInventoryCategory('ALL');
    setLowStockOnly(false);

    if (matchedPart) {
      setInventorySearch(matchedPart.sku);
      const b = OpesAutoEngine.getBalance(selectedLoc, matchedPart.sku);
      const phys = physicalOnHandQty(b);
      const avail = availableQty(b);
      setFeedback({
        tone: 'success',
        text: fr
          ? `Étiquette scannée : ${matchedPart.sku} — ${matchedPart.nameFr} (Site ${selectedLoc} : ${phys} physique, ${avail} disponible).`
          : `Label scanned: ${matchedPart.sku} — ${matchedPart.nameEn} (${selectedLoc}: ${phys} on hand, ${avail} available).`,
      });
    } else {
      setInventorySearch(scannedCode.trim());
      setFeedback({
        tone: 'warning',
        text: fr
          ? `Code scanné « ${scannedCode.trim()} » appliqué au filtre, aucune correspondance exacte SKU/code-barres trouvée.`
          : `Scanned code "${scannedCode.trim()}" applied to search; no exact SKU/barcode match found.`,
      });
    }
  };

  useEffect(() => {
    if (!historyPart && !detailPart) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (historyPart) {
          setHistoryPart(null);
        } else if (detailPart) {
          setDetailPart(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [historyPart, detailPart]);

  const canExportInventoryCsv =
    profile.canApproveTransfer ||
    profile.canConfirmReceipt ||
    profile.canApproveAdjustment ||
    profile.canViewCostAndFinance ||
    role === 'AUDITOR';

  const handleExportInventoryCsv = () => {
    if (!canExportInventoryCsv) {
      setFeedback({
        tone: 'danger',
        text: fr
          ? `Export refusé : le rôle ${profile.titleFr} ne dispose pas des droits d’exportation des rapports de stock.`
          : `Export denied: role ${profile.titleEn} is not authorized to download stock reports.`,
      });
      return;
    }
    if (filteredInventoryRows.length === 0) {
      setFeedback({
        tone: 'warning',
        text: fr
          ? 'Aucune ligne de stock à exporter pour les filtres actuels.'
          : 'No inventory rows match the active filters for CSV export.',
      });
      return;
    }

    const headers = [
      'SKU',
      fr ? 'Désignation' : 'Part Name',
      fr ? 'Réf. OEM' : 'OEM Ref',
      fr ? 'Marque' : 'Brand',
      fr ? 'Catégorie' : 'Category',
      fr ? 'Site' : 'Location',
      fr ? 'Statut Alerte' : 'Stock Alert',
      fr ? 'Physique (quantity_on_hand)' : 'On Hand (quantity_on_hand)',
      fr ? 'Seuil Min' : 'Min Threshold',
      fr ? 'Vendable' : 'Sellable',
      fr ? 'Réservé' : 'Reserved',
      fr ? 'Hors-ligne' : 'Offline Allocated',
      fr ? 'Disponible' : 'Available',
      fr ? 'En Transit' : 'In Transit',
      fr ? 'Quarantaine' : 'Quarantine',
      ...(profile.canViewCostAndFinance ? [fr ? 'Valeur CMP (XAF)' : 'WAC Value (XAF)'] : []),
    ];

    const rows = filteredInventoryRows.map(
      ({ part, balance: b, quantityOnHand: phys, available: avail, threshold, isOutOfStock, isLowStock }) => [
        part.sku,
        fr ? part.nameFr : part.nameEn,
        part.oemRef,
        part.brand,
        part.category,
        selectedLoc,
        isOutOfStock
          ? fr
            ? 'Rupture'
            : 'Out of Stock'
          : isLowStock
            ? fr
              ? 'Stock bas'
              : 'Low Stock'
            : 'Normal',
        phys,
        threshold,
        b.sellable,
        b.reserved,
        b.offlineAllocated,
        avail,
        b.inTransit,
        b.quarantine,
        ...(profile.canViewCostAndFinance ? [(phys + b.inTransit) * part.movingAvgCostXaf] : []),
      ]
    );

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `opes-auto-stock-${selectedLoc.toLowerCase()}-${dateStamp}.csv`;
    exportStatementCsv(filename, headers, rows);
    setFeedback({
      tone: 'success',
      text: fr
        ? `Rapport CSV téléchargé : ${rows.length} ligne(s) pour le site ${selectedLoc} (${filename}).`
        : `CSV stock report downloaded: ${rows.length} row(s) for ${selectedLoc} (${filename}).`,
    });
  };

  const partAllMovements = useMemo(() => {
    if (!historyPart) return [];
    return state.movements
      .filter((m) => m.sku === historyPart.sku)
      .sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));
  }, [state.movements, historyPart]);

  const partVisibleMovements = useMemo(() => {
    if (historyScope === 'ALL') return partAllMovements;
    return partAllMovements.filter((m) => m.locationCode === selectedLoc);
  }, [partAllMovements, historyScope, selectedLoc]);

  const handleExportPartHistoryCsv = () => {
    if (!historyPart || partVisibleMovements.length === 0) return;
    if (!canExportInventoryCsv) {
      setFeedback({
        tone: 'danger',
        text: fr
          ? `Export refusé : le rôle ${profile.titleFr} ne dispose pas des droits d’exportation.`
          : `Export denied: role ${profile.titleEn} is not authorized to export stock history.`,
      });
      return;
    }
    const headers = [
      fr ? 'Horodatage (Douala)' : 'Timestamp (Douala)',
      fr ? 'Type Mouvement' : 'Movement Type',
      fr ? 'Réf. Document' : 'Document Ref',
      fr ? 'Réf. Autorisation' : 'Authorization Ref',
      fr ? 'Site' : 'Location',
      fr ? 'Compartiment' : 'Bucket',
      fr ? 'Quantité Signée' : 'Signed Qty',
      fr ? 'Acteur' : 'Actor',
      fr ? 'Rôle' : 'Role',
      ...(profile.canViewCostAndFinance ? [fr ? 'Coût Unit. (XAF)' : 'Unit Cost (XAF)'] : []),
    ];
    const rows = partVisibleMovements.map((m) => [
      formatDoualaDateTime(m.timestampIso, locale),
      m.documentType,
      m.documentRef,
      m.authorizationRef,
      m.locationCode,
      m.bucket,
      m.signedQty,
      m.actorName,
      m.actorRole,
      ...(profile.canViewCostAndFinance ? [m.unitCostXaf] : []),
    ]);
    const dateStamp = new Date().toISOString().slice(0, 10);
    exportStatementCsv(`opes-auto-movements-${historyPart.sku.toLowerCase()}-${dateStamp}.csv`, headers, rows);
  };

  // Transfer request form
  const [reqSrc, setReqSrc] = useState('WH1');
  const [reqDst, setReqDst] = useState('SH1');
  const [reqSku, setReqSku] = useState('OA-0001');
  const [reqQty, setReqQty] = useState('5');
  const [reqReason, setReqReason] = useState('Réapprovisionnement rayon freinage boutique SH1');

  // Partial approval inputs keyed by transferId
  const [approveQtyMap, setApproveQtyMap] = useState<Record<string, string>>({});

  // Independent receipt inputs keyed by transferId
  const [receiptInputs, setReceiptInputs] = useState<
    Record<string, { good: string; damaged: string; missing: string; note: string }>
  >({});

  // Blind stock count form
  const [countLoc, setCountLoc] = useState(branchLocations[0]?.code || profile.defaultLocationCode || 'SH1');
  const [countSku, setCountSku] = useState('OA-0002');
  const [countQty, setCountQty] = useState('8');
  const [countReason, setCountReason] = useState('Contrôle tournant aveugle hebdomadaire');

  useEffect(() => {
    if (branchLocations.length === 0) return;
    if (!branchLocations.some((l) => l.code === selectedLoc)) {
      setSelectedLoc(branchLocations[0].code);
    }
    if (!branchLocations.some((l) => l.code === reqSrc)) {
      setReqSrc(branchLocations[0].code);
    }
    if (!branchLocations.some((l) => l.code === countLoc)) {
      setCountLoc(branchLocations[0].code);
    }
    setSelectedSkus([]);
  }, [state.activeBranchId, branchLocations]);

  const branchTransfers = useMemo(
    () =>
      state.transfers.filter(
        (t) => branchLocCodeSet.has(t.sourceLocationCode) || branchLocCodeSet.has(t.destinationLocationCode)
      ),
    [state.transfers, branchLocCodeSet]
  );

  const branchDiscrepancies = useMemo(
    () =>
      state.discrepancies.filter(
        (d) => branchLocCodeSet.has(d.sourceLocationCode) || branchLocCodeSet.has(d.destinationLocationCode)
      ),
    [state.discrepancies, branchLocCodeSet]
  );

  const branchStockCounts = useMemo(
    () => state.stockCounts.filter((c) => branchLocCodeSet.has(c.locationCode)),
    [state.stockCounts, branchLocCodeSet]
  );

  const branchAuditSessions = useMemo(
    () => state.auditSessions.filter((s) => branchLocCodeSet.has(s.locationCode)),
    [state.auditSessions, branchLocCodeSet]
  );

  const replenishmentAlerts = useMemo(() => {
    const alerts: {
      locationCode: string;
      locationType: 'SHOP' | 'WAREHOUSE';
      sku: string;
      name: string;
      avail: number;
      inTransit: number;
      minStock: number;
      maxStock: number;
      suggestedQty: number;
    }[] = [];
    for (const loc of branchLocations) {
      for (const part of state.parts.slice(0, 100)) {
        const b = OpesAutoEngine.getBalance(loc.code, part.sku);
        const avail = availableQty(b);
        const projected = avail + b.inTransit;
        const threshold = loc.type === 'WAREHOUSE' ? Math.round(part.minStock * 1.5) : part.minStock;
        if (projected < threshold) {
          alerts.push({
            locationCode: loc.code,
            locationType: loc.type,
            sku: part.sku,
            name: fr ? part.nameFr : part.nameEn,
            avail,
            inTransit: b.inTransit,
            minStock: threshold,
            maxStock: part.maxStock,
            suggestedQty: Math.max(1, part.maxStock - projected),
          });
        }
      }
    }
    return alerts;
  }, [state.balances, branchLocations, state.parts, fr]);

  const handleRequestTransfer = (): boolean => {
    const res = OpesAutoEngine.requestTransfer({
      role,
      isOffline,
      sourceLocationCode: reqSrc,
      destinationLocationCode: reqDst,
      sku: reqSku,
      requestedQty: Number(reqQty),
      reason: reqReason,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  const handleApproveTransfer = (trfId: string, defaultQty: number, version: number) => {
    const approvedQty = Number(approveQtyMap[trfId] ?? defaultQty);
    const res = OpesAutoEngine.approveTransferAndReserve({
      role,
      isOffline,
      transferId: trfId,
      approvedQty,
      expectedVersion: version,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok && res.data && selectedTransfer?.id === trfId) setSelectedTransfer(res.data);
  };

  const handleDispatch = (trfId: string, version: number) => {
    const res = OpesAutoEngine.dispatchTransfer({ role, isOffline, transferId: trfId, expectedVersion: version });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok && res.data && selectedTransfer?.id === trfId) setSelectedTransfer(res.data);
  };

  const openReceiptPopup = (trf: StockTransferRecord) => {
    setReceiptModalTrf(trf);
    setModalGoodQty(String(trf.dispatchedQty));
    setModalDamagedQty('0');
    setModalMissingQty('0');
    setModalEvidenceNote('');
  };

  const handleConfirmReceiptModal = (): boolean => {
    if (!receiptModalTrf) return false;
    const good = Number(modalGoodQty);
    const damaged = Number(modalDamagedQty || 0);
    const missing = Number(modalMissingQty || 0);
    const note = modalEvidenceNote.trim();
    if (
      Number.isNaN(good) ||
      Number.isNaN(damaged) ||
      Number.isNaN(missing) ||
      good < 0 ||
      damaged < 0 ||
      missing < 0 ||
      good + damaged + missing !== receiptModalTrf.dispatchedQty
    ) {
      setFeedback({
        tone: 'danger',
        text: fr
          ? `Somme Bon (${good}) + Avarié (${damaged}) + Manquant (${missing}) doit égaler exactement ${receiptModalTrf.dispatchedQty}.`
          : `Good (${good}) + Damaged (${damaged}) + Missing (${missing}) must equal dispatched qty (${receiptModalTrf.dispatchedQty}).`,
      });
      return false;
    }
    if ((damaged > 0 || missing > 0) && !note) {
      setFeedback({
        tone: 'danger',
        text: fr ? 'Preuve / observation obligatoire lorsqu’un avarié ou manquant est signalé.' : 'Evidence note is required whenever damaged or missing qty > 0.',
      });
      return false;
    }
    const res = OpesAutoEngine.confirmReceipt({
      role,
      isOffline,
      transferId: receiptModalTrf.id,
      goodQty: good,
      damagedQty: damaged,
      missingQty: missing,
      evidenceNote: note,
      expectedVersion: receiptModalTrf.version,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    if (res.ok && res.data && selectedTransfer?.id === receiptModalTrf.id) setSelectedTransfer(res.data);
    return res.ok;
  };

  const openTransferDoc = (
    trf: StockTransferRecord,
    kind: 'TRANSFER_SLIP' | 'PICK_LIST' | 'DELIVERY_NOTE'
  ) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind,
      docRef: `${kind === 'PICK_LIST' ? 'PKL' : kind === 'DELIVERY_NOTE' ? 'BL' : 'TRF'}-${trf.reference}`,
      recipientTitle: `${trf.sourceLocationCode} -> ${trf.destinationLocationCode}`,
      recipientSubtitle: `${trf.sku} · ${trf.partName}`,
      subjectLine:
        kind === 'PICK_LIST'
          ? fr ? `Bon de Prélèvement Entrepôt — ${trf.reference}` : `Warehouse Pick List — ${trf.reference}`
          : kind === 'DELIVERY_NOTE'
            ? fr ? `Bon de Livraison / Colisage Transit — ${trf.reference}` : `Dispatch Delivery Note — ${trf.reference}`
            : fr ? `Bordereau de Transfert Inter-Sites — ${trf.reference}` : `Inter-Site Stock Transfer Slip — ${trf.reference}`,
      issueDate: formatDoualaDateTime(trf.updatedAtIso, locale),
      validUntilOrPeriod: trf.status,
      metaFields: [
        { label: fr ? 'Demandeur' : 'Requester', value: trf.requesterName },
        { label: fr ? 'Approbateur (SoD)' : 'Approver', value: trf.approverName || '—' },
        { label: fr ? 'Expéditeur' : 'Dispatcher', value: trf.dispatcherName || '—' },
        { label: fr ? 'Réceptionnaire' : 'Receiver', value: trf.receiverName || '—' },
      ],
      lineItems: [
        {
          description: `${trf.sku} — ${trf.partName} (${trf.sourceLocationCode} -> ${trf.destinationLocationCode})`,
          qty: trf.dispatchedQty || trf.approvedQty || trf.requestedQty,
          unitPriceXaf: trf.unitCostSnapshotXaf,
          totalXaf: (trf.dispatchedQty || trf.approvedQty || trf.requestedQty) * trf.unitCostSnapshotXaf,
        },
      ],
      notes: trf.reason || 'Chaîne de contrôle OPES AUTO (SoD appliquée).',
    });
  };

  const openStocktakeDoc = (c: StockCountRecord) => {
    if (!onOpenDocument) return;
    onOpenDocument({
      kind: 'STOCKTAKE_SHEET',
      docRef: c.reference,
      recipientTitle: `${c.locationCode} — ${c.sku}`,
      recipientSubtitle: c.partName,
      subjectLine: fr ? `Feuille de Comptage & Écart d'Inventaire — ${c.reference}` : `Stocktake Sheet & Variance Record — ${c.reference}`,
      issueDate: formatDoualaDateTime(c.createdAtIso, locale),
      validUntilOrPeriod: c.status,
      metaFields: [
        { label: fr ? 'Compteur' : 'Counter', value: c.countedByName },
        { label: fr ? 'Valideur' : 'Approver', value: c.approvedByName || '—' },
        { label: fr ? 'Qté Comptée' : 'Counted Qty', value: String(c.physicalCountedQty) },
        { label: fr ? 'Écart' : 'Delta', value: String(c.deltaQty) },
      ],
      lineItems: [
        {
          description: `${c.sku} — ${c.partName} (${c.reason})`,
          qty: c.physicalCountedQty,
          unitPriceXaf: 0,
          totalXaf: 0,
        },
      ],
    });
  };

  const handleResolveDiscrepancy = (
    discId: string,
    resolutionAction: 'RETURN_TO_SOURCE' | 'WRITE_OFF_LOSS' | 'RECOVERED_LATE'
  ) => {
    const res = OpesAutoEngine.resolveDiscrepancy({ role, isOffline, discrepancyId: discId, resolutionAction });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  const handleBlindCount = (): boolean => {
    const res = OpesAutoEngine.submitBlindStockCount({
      role,
      isOffline,
      locationCode: countLoc,
      sku: countSku,
      physicalCountedQty: Number(countQty),
      reason: countReason,
    });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
    return res.ok;
  };

  const handleApproveCount = (countId: string) => {
    const res = OpesAutoEngine.approveStockCountAdjustment({ role, isOffline, countId });
    setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#D5DCE4] pb-4">
        <div>
          <h1 className="text-[24px] font-bold tracking-tight text-[#172B3E]">
            {activeSection === 'INVENTORY' && (fr ? 'Stock Multi-Sites & Valorisation CMP' : 'Multi-Location Inventory & WAC Ledger')}
            {activeSection === 'TRANSFERS' && (fr ? 'Transferts de Stock & Approbations' : 'Stock Transfers & Manager Approvals')}
            {activeSection === 'DISPATCH' && (fr ? 'Expédition, Réception Indépendante & Écarts' : 'Dispatch, Independent Receipt & Discrepancies')}
            {activeSection === 'STOCKTAKE' && (fr ? 'Inventaires Aveugles & Ajustements' : 'Blind Stocktaking & Approved Adjustments')}
            {activeSection === 'REPLENISHMENT' && (fr ? 'Réapprovisionnement Min/Max' : 'Min-Max Replenishment Suggestions')}
          </h1>
          <p className="text-[14px] text-[#4B5E71] mt-1">
            {fr
              ? 'Chaîne stricte : Demande → Approbation & Réservation indépendante → Expédition → Transit → Réception indépendante → Quarantaine/Correction.'
              : 'Strict chain: Request → Independent Approval & Reservation → Dispatch → Transit → Independent Receipt → Discrepancy/Correction.'}
          </p>
        </div>
        <div className="text-right space-y-0.5">
          <div className="text-[13px] font-semibold text-[#0F766E]">
            {fr ? 'Agence :' : 'Branch:'} {activeBranch.code} · {activeBranch.name} ({branchLocations.map((l) => l.code).join(', ')})
          </div>
          <div className="text-[12px] font-medium text-[#4B5E71]">
            {fr ? 'Acteur :' : 'Actor:'} {profile.actorName} ({role})
          </div>
        </div>
      </div>

      {feedback && (
        <FeedbackBanner tone={feedback.tone} text={feedback.text} onDismiss={() => setFeedback(null)} />
      )}

      {/* Visual End-to-End Stock & Transfer Journey Stepper */}
      <JourneyStepper
        title={fr ? 'Cycle de Vie Stock, Transferts Inter-Sites & Inventaires (M05–M08 · M19)' : 'End-to-End Stock, Transfer & Audit Journey'}
        steps={[
          {
            id: 'INVENTORY',
            label: fr ? '1. Stock Réseau 6 Compartiments' : '1. 6-Bucket Stock',
            status: activeSection === 'INVENTORY' ? 'active' : 'done',
            count: branchLocations.length,
          },
          {
            id: 'REQUESTED',
            label: fr ? '2. Transferts Demandés' : '2. Requested Transfers',
            status: activeSection === 'TRANSFERS' ? 'active' : 'done',
            count: branchTransfers.filter((t) => t.status === 'SUBMITTED').length,
          },
          {
            id: 'APPROVED',
            label: fr ? '3. À Expédier (Réservé)' : '3. Ready for Dispatch',
            status: activeSection === 'DISPATCH' ? 'active' : 'done',
            count: branchTransfers.filter((t) => t.status === 'APPROVED_RESERVED').length,
          },
          {
            id: 'TRANSIT',
            label: fr ? '4. En Transit / Écarts' : '4. Transit / Discrepancies',
            status: branchDiscrepancies.some((d) => d.status !== 'RESOLVED') ? 'blocked' : 'done',
            count: branchTransfers.filter((t) => t.status === 'DISPATCHED_IN_TRANSIT').length,
          },
          {
            id: 'STOCKTAKE',
            label: fr ? '5. Inventaires & Réappro' : '5. Stocktakes & Replen.',
            status: activeSection === 'STOCKTAKE' || activeSection === 'REPLENISHMENT' ? 'active' : 'done',
            count: branchStockCounts.filter((c) => c.status === 'SUBMITTED_BLIND').length + replenishmentAlerts.length,
          },
        ]}
      />

      {/* M05: INVENTORY BALANCES BY 6 BUCKETS */}
      {activeSection === 'INVENTORY' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <label htmlFor="inv-part-search" className="sr-only">
                  {fr ? 'Rechercher par SKU, désignation ou catégorie' : 'Search by SKU, part name, or category'}
                </label>
                <Search
                  className="w-4 h-4 text-[#4B5E71] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="inv-part-search"
                  type="search"
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                  placeholder={
                    fr
                      ? 'Rechercher une pièce par SKU, désignation ou catégorie...'
                      : 'Filter spare parts by SKU, name, or category...'
                  }
                  className="erp-input w-full pl-9 pr-9"
                />
                {inventorySearch && (
                  <button
                    type="button"
                    onClick={() => setInventorySearch('')}
                    aria-label={fr ? 'Effacer la recherche' : 'Clear search'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#4B5E71] hover:text-[#172B3E] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setQrScannerOpen(true)}
                className="erp-btn-primary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <QrCode className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fr ? 'Scanner QR' : 'Scan QR'}</span>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="inv-category-select" className="sr-only">
                  {fr ? 'Catégorie' : 'Category'}
                </label>
                <select
                  id="inv-category-select"
                  value={inventoryCategory}
                  onChange={(e) => setInventoryCategory(e.target.value)}
                  className="erp-input"
                >
                  {inventoryCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'ALL' ? (fr ? 'Toutes catégories' : 'All Categories') : cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="inv-loc-select" className="text-[13px] font-semibold text-[#172B3E] whitespace-nowrap">
                  {fr ? `Site (${activeBranch.code}) :` : `Location (${activeBranch.code}):`}
                </label>
                <select
                  id="inv-loc-select"
                  value={selectedLoc}
                  onChange={(e) => setSelectedLoc(e.target.value)}
                  className="erp-input"
                >
                  {branchLocations.map((l) => (
                    <option key={l.id} value={l.code}>
                      {l.code} — {l.name}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                aria-pressed={lowStockOnly}
                onClick={() => setLowStockOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-[13px] font-semibold rounded-[8px] border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                  lowStockOnly
                    ? 'bg-[#FFF4DB] border-[#D97706] text-[#7A4600]'
                    : 'bg-white border-[#CBD5E1] text-[#172B3E] hover:bg-[#F8FAFC]'
                }`}
              >
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${lowStockOnly || lowStockCount > 0 ? 'text-[#B45309]' : 'text-[#4B5E71]'}`}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {fr ? `Stock bas (${lowStockCount})` : `Low Stock (${lowStockCount})`}
                </span>
              </button>

              {hasActiveInventoryFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setInventorySearch('');
                    setInventoryCategory('ALL');
                    setLowStockOnly(false);
                  }}
                  className="erp-btn-secondary whitespace-nowrap shrink-0"
                >
                  {fr ? 'Réinitialiser' : 'Reset'}
                </button>
              )}

              <button
                type="button"
                aria-pressed={showInventoryOverview}
                onClick={() => setShowInventoryOverview((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 text-[13px] font-semibold rounded-[8px] border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                  showInventoryOverview
                    ? 'bg-[#E6F4F1] border-[#0F766E] text-[#0F766E]'
                    : 'bg-white border-[#CBD5E1] text-[#172B3E] hover:bg-[#F8FAFC]'
                }`}
              >
                <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fr ? 'Tendances 30j' : '30-Day Overview'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportInventoryCsv}
                className="erp-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{fr ? 'Exporter CSV' : 'Export CSV'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#4B5E71] border-t border-[#EAEEF3] pt-2.5">
              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <span>
                  {fr
                    ? `Affichage de ${visibleInventoryRows.length} sur ${filteredInventoryRows.length} pièce(s)`
                    : `Showing ${visibleInventoryRows.length} of ${filteredInventoryRows.length} part(s)`}
                </span>
                <span aria-hidden="true">·</span>
                <span className={lowStockCount > 0 ? 'font-semibold text-[#7A4600]' : 'text-[#4B5E71]'}>
                  {fr
                    ? `${lowStockCount} alerte(s) stock bas (< seuil site ${selectedLoc})`
                    : `${lowStockCount} low-stock alert(s) (< ${selectedLoc} threshold)`}
                </span>
              </div>
              <span>
                {fr
                  ? 'Physique = Vendable + Quarantaine + Avarié · Disponible = Vendable − Réservé − Hors-ligne'
                  : 'Physical = Sellable + Quarantine + Damaged · Available = Sellable − Reserved − Offline'}
              </span>
            </div>
          </div>

          {showInventoryOverview && (
            <InventoryOverviewAnalytics role={role} locale={locale} />
          )}

          {/* Contextual Batch Update Bar (Category Reclassification or Governed Warehouse Transfer) */}
          {selectedSkus.length > 0 && (
            <form
              onSubmit={handleBatchUpdateSubmit}
              className="erp-panel p-4 border-[#0F766E] bg-[#F8FAFC] space-y-3"
              aria-label={fr ? 'Mise à jour groupée de l’inventaire' : 'Batch inventory update'}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex items-center gap-2 text-[14px] font-semibold text-[#172B3E]">
                    <Layers className="w-4 h-4 text-[#0F766E] shrink-0" aria-hidden="true" />
                    <span className="tabular-nums">
                      {fr
                        ? `${selectedSkus.length} pièce(s) sélectionnée(s)`
                        : `${selectedSkus.length} item(s) selected`}
                    </span>
                  </div>
                  <div
                    role="group"
                    aria-label={fr ? 'Type d’action groupée' : 'Batch update mode'}
                    className="inline-flex items-center gap-1 p-1 bg-[#E6ECF2] rounded-md"
                  >
                    <button
                      type="button"
                      onClick={() => setBatchAction('CATEGORY')}
                      className={`px-3 py-1.5 text-[12px] font-semibold rounded whitespace-nowrap transition-colors ${
                        batchAction === 'CATEGORY'
                          ? 'bg-white text-[#172B3E]'
                          : 'text-[#4B5E71] hover:text-[#172B3E]'
                      }`}
                    >
                      {fr ? 'Mettre à jour la catégorie' : 'Update Category'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBatchAction('WAREHOUSE')}
                      className={`px-3 py-1.5 text-[12px] font-semibold rounded whitespace-nowrap transition-colors ${
                        batchAction === 'WAREHOUSE'
                          ? 'bg-white text-[#172B3E]'
                          : 'text-[#4B5E71] hover:text-[#172B3E]'
                      }`}
                    >
                      {fr ? 'Transférer vers un entrepôt' : 'Move to Warehouse'}
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSkus([])}
                  className="text-[12px] font-semibold text-[#4B5E71] hover:text-[#172B3E] whitespace-nowrap"
                >
                  {fr ? 'Tout désélectionner' : 'Clear Selection'}
                </button>
              </div>

              {batchAction === 'CATEGORY' ? (
                <div className="flex flex-wrap items-end gap-3">
                  <label className="space-y-1 text-[12px] min-w-[220px]">
                    <span className="font-semibold text-[#172B3E]">
                      {fr ? 'Nouvelle catégorie cible' : 'Target Category'}
                    </span>
                    <select
                      value={batchCategory}
                      onChange={(e) => setBatchCategory(e.target.value)}
                      className="erp-input w-full"
                    >
                      {inventoryCategories
                        .filter((cat) => cat !== 'ALL')
                        .map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      <option value="__CUSTOM__">
                        {fr ? '+ Nouvelle catégorie personnalisée...' : '+ Custom category...'}
                      </option>
                    </select>
                  </label>
                  {batchCategory === '__CUSTOM__' && (
                    <label className="space-y-1 text-[12px] min-w-[220px]">
                      <span className="font-semibold text-[#172B3E]">
                        {fr ? 'Nom de la catégorie' : 'Custom Category Name'}
                      </span>
                      <input
                        type="text"
                        value={batchCustomCategory}
                        onChange={(e) => setBatchCustomCategory(e.target.value)}
                        placeholder={fr ? 'Ex: Suspension lourde' : 'e.g. Heavy Suspension'}
                        className="erp-input w-full"
                        required
                      />
                    </label>
                  )}
                  <button type="submit" className="erp-btn-primary whitespace-nowrap shrink-0">
                    {fr
                      ? `Appliquer la catégorie (${selectedSkus.length})`
                      : `Apply Category (${selectedSkus.length})`}
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <label className="space-y-1 text-[12px]">
                      <span className="font-semibold text-[#172B3E]">
                        {fr ? `Site destination (depuis ${selectedLoc})` : `Destination Warehouse (from ${selectedLoc})`}
                      </span>
                      <select
                        value={batchDestLoc}
                        onChange={(e) => setBatchDestLoc(e.target.value)}
                        className="erp-input w-full"
                      >
                        {availableDestinationLocations.map((l) => (
                          <option key={l.id} value={l.code}>
                            {l.code} — {l.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1 text-[12px]">
                      <span className="font-semibold text-[#172B3E]">
                        {fr ? 'Quantité à transférer' : 'Quantity Mode'}
                      </span>
                      <select
                        value={batchQtyMode}
                        onChange={(e) => setBatchQtyMode(e.target.value as 'ALL_AVAILABLE' | 'FIXED')}
                        className="erp-input w-full"
                      >
                        <option value="FIXED">
                          {fr ? 'Quantité fixe par pièce' : 'Fixed qty per item'}
                        </option>
                        <option value="ALL_AVAILABLE">
                          {fr ? 'Tout le stock disponible' : 'All available stock'}
                        </option>
                      </select>
                    </label>

                    {batchQtyMode === 'FIXED' ? (
                      <label className="space-y-1 text-[12px]">
                        <span className="font-semibold text-[#172B3E]">
                          {fr ? 'Qté par pièce' : 'Qty per Item'}
                        </span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          value={batchFixedQty}
                          onChange={(e) => setBatchFixedQty(e.target.value)}
                          className="erp-input w-full tabular-nums"
                          required
                        />
                      </label>
                    ) : (
                      <div className="text-[12px] text-[#4B5E71] pb-2">
                        {fr
                          ? `Chaque SKU transférera son solde disponible sur ${selectedLoc}.`
                          : `Each SKU will request its full available balance at ${selectedLoc}.`}
                      </div>
                    )}

                    <label className="space-y-1 text-[12px]">
                      <span className="font-semibold text-[#172B3E]">
                        {fr ? 'Motif du transfert' : 'Transfer Reason'}
                      </span>
                      <input
                        type="text"
                        value={batchReason}
                        onChange={(e) => setBatchReason(e.target.value)}
                        className="erp-input w-full"
                        required
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[12px] text-[#4B5E71]">
                      {fr
                        ? 'Chaque réaffectation d’entrepôt crée une demande de transfert soumise à validation indépendante du Responsable Stock.'
                        : 'Each warehouse relocation creates a governed transfer request awaiting independent Stock Manager approval.'}
                    </span>
                    <button type="submit" className="erp-btn-primary whitespace-nowrap shrink-0">
                      {fr
                        ? `Soumettre les transferts (${selectedSkus.length})`
                        : `Submit Transfers (${selectedSkus.length})`}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}

          <div className="erp-panel overflow-x-auto">
            <table className="erp-table">
              <thead>
                <tr>
                  <th className="w-10 text-center">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAllVisible}
                      disabled={visibleSkus.length === 0}
                      aria-label={fr ? 'Sélectionner toutes les pièces affichées' : 'Select all visible spare parts'}
                      className="w-4 h-4 accent-[#0F766E] rounded cursor-pointer"
                    />
                  </th>
                  <th>SKU</th>
                  <th>{fr ? 'Désignation & Catégorie' : 'Part Name & Category'}</th>
                  <th>{fr ? 'Alerte Stock' : 'Stock Alert'}</th>
                  <th className="text-right">{fr ? 'Physique / Seuil' : 'On Hand / Min'}</th>
                  <th className="text-right">{fr ? 'Vendable' : 'Sellable'}</th>
                  <th className="text-right">{fr ? 'Réservé' : 'Reserved'}</th>
                  <th className="text-right">{fr ? 'Hors-ligne' : 'Offline'}</th>
                  <th className="text-right">{fr ? 'Disponible' : 'Available'}</th>
                  <th className="text-right">{fr ? 'Transit' : 'Transit'}</th>
                  <th className="text-right">{fr ? 'Quarantaine' : 'Quarantine'}</th>
                  {profile.canViewCostAndFinance && <th className="text-right">{fr ? 'Valeur CMP' : 'WAC Value'}</th>}
                  <th className="text-right">{fr ? 'Actions' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody>
                {visibleInventoryRows.length === 0 ? (
                  <tr>
                    <td colSpan={profile.canViewCostAndFinance ? 13 : 12} className="py-10 text-center">
                      <div className="space-y-2">
                        <p className="text-[14px] font-medium text-[#172B3E]">
                          {lowStockOnly
                            ? fr
                              ? `Aucune alerte de stock bas sur ${selectedLoc} pour les critères sélectionnés.`
                              : `No low-stock items at ${selectedLoc} for the current filter.`
                            : fr
                              ? 'Aucune pièce de rechange ne correspond à votre filtre.'
                              : 'No spare parts match your search or category filter.'}
                        </p>
                        <p className="text-[13px] text-[#4B5E71]">
                          {fr
                            ? 'Essayez un autre SKU, une désignation ou réinitialisez les filtres actifs.'
                            : 'Try another SKU, part name, or reset the active filters.'}
                        </p>
                        {hasActiveInventoryFilter && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setInventorySearch('');
                                setInventoryCategory('ALL');
                                setLowStockOnly(false);
                              }}
                              className="erp-btn-secondary whitespace-nowrap"
                            >
                              {fr ? 'Réinitialiser les filtres' : 'Reset Filters'}
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  visibleInventoryRows.map(({ part, balance: b, quantityOnHand: phys, available: avail, threshold, isOutOfStock, isLowStock }) => {
                    const isSelected = selectedSkuSet.has(part.sku);
                    return (
                    <tr
                      key={part.id}
                      className={
                        isSelected
                          ? 'bg-[#F0FDFA] hover:bg-[#CCFBF1]/60'
                          : isOutOfStock
                            ? 'bg-[#FEF2F2]/70 hover:bg-[#FEE2E2]/70'
                            : isLowStock
                              ? 'bg-[#FFFBEB]/80 hover:bg-[#FEF3C7]/70'
                              : undefined
                      }
                    >
                      <td className="text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSkuSelection(part.sku)}
                          aria-label={fr ? `Sélectionner ${part.sku}` : `Select ${part.sku}`}
                          className="w-4 h-4 accent-[#0F766E] rounded cursor-pointer"
                        />
                      </td>
                      <td className="font-semibold tabular-nums">
                        <button
                          type="button"
                          onClick={() => setDetailPart(part)}
                          className="font-semibold tabular-nums text-[#0F766E] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] rounded"
                        >
                          {part.sku}
                        </button>
                      </td>
                      <td>
                        <div className="font-medium text-[#172B3E]">{fr ? part.nameFr : part.nameEn}</div>
                        <div className="text-[12px] text-[#4B5E71]">
                          {part.oemRef} · {part.brand} · {part.category}
                        </div>
                      </td>
                      <td>
                        {isOutOfStock ? (
                          <StatusLabel tone="danger" label={fr ? 'Rupture' : 'Out of Stock'} />
                        ) : isLowStock ? (
                          <StatusLabel tone="warning" label={fr ? 'Stock bas' : 'Low Stock'} />
                        ) : (
                          <span className="text-[12px] text-[#4B5E71] whitespace-nowrap">
                            {fr ? 'Normal' : 'Normal'}
                          </span>
                        )}
                      </td>
                      <td className="text-right tabular-nums whitespace-nowrap">
                        <span
                          className={
                            isOutOfStock
                              ? 'font-bold text-[#A12222]'
                              : isLowStock
                                ? 'font-bold text-[#92400E]'
                                : 'font-medium text-[#172B3E]'
                          }
                        >
                          {phys}
                        </span>
                        <span className="text-[12px] text-[#4B5E71]"> / {threshold}</span>
                      </td>
                      <td className="text-right tabular-nums">{b.sellable}</td>
                      <td className="text-right tabular-nums text-[#92400E]">{b.reserved}</td>
                      <td className="text-right tabular-nums text-[#1D4ED8]">{b.offlineAllocated}</td>
                      <td className="text-right tabular-nums font-bold text-[#0F766E]">{avail}</td>
                      <td className="text-right tabular-nums">{b.inTransit}</td>
                      <td className="text-right tabular-nums text-[#B91C1C]">{b.quarantine}</td>
                      {profile.canViewCostAndFinance && (
                        <td className="text-right tabular-nums">{formatXaf((phys + b.inTransit) * part.movingAvgCostXaf, locale)}</td>
                      )}
                      <td className="text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailPart(part)}
                            className="erp-btn-secondary min-h-[40px] !py-1 !px-2.5 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <QrCode className="w-3.5 h-3.5 shrink-0 text-[#0F766E]" aria-hidden="true" />
                            <span>{fr ? 'Détails / QR' : 'Details / QR'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryScope('LOCATION');
                              setHistoryPart(part);
                            }}
                            className="erp-btn-secondary min-h-[40px] !py-1 !px-2.5 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                          >
                            <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>{fr ? 'Historique' : 'History'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Stock Movements History Modal */}
          {historyPart && (() => {
            const modalBalance = OpesAutoEngine.getBalance(selectedLoc, historyPart.sku);
            const modalOnHand = physicalOnHandQty(modalBalance);
            const modalAvailable = availableQty(modalBalance);
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="stock-history-modal-title"
                className="fixed inset-0 z-50 flex items-center justify-center bg-[#172B3E]/50 p-4"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setHistoryPart(null);
                  }
                }}
              >
                <div className="bg-white border border-[#D5DCE4] rounded-[8px] w-full max-w-4xl max-h-[85vh] flex flex-col">
                  <div className="flex items-start justify-between gap-4 p-4 border-b border-[#D5DCE4]">
                    <div className="space-y-1 min-w-0">
                      <h2 id="stock-history-modal-title" className="text-[18px] font-bold text-[#172B3E] tabular-nums">
                        {fr ? 'Historique des mouvements de stock' : 'Stock Movement History'} — {historyPart.sku}
                      </h2>
                      <p className="text-[13px] text-[#4B5E71] truncate">
                        {fr ? historyPart.nameFr : historyPart.nameEn} · {historyPart.oemRef} · {historyPart.brand} · {historyPart.category}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHistoryPart(null)}
                      aria-label={fr ? 'Fermer l’historique' : 'Close history modal'}
                      className="p-2 text-[#4B5E71] hover:text-[#172B3E] rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] shrink-0"
                    >
                      <X className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="px-4 py-3 bg-[#F4F6F8] border-b border-[#EAEEF3] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#172B3E] tabular-nums">
                      <span>
                        {fr ? `Site ${selectedLoc} — Physique : ` : `Location ${selectedLoc} — On Hand: `}
                        <strong>{modalOnHand}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {fr ? 'Disponible : ' : 'Available: '}
                        <strong className="text-[#0F766E]">{modalAvailable}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {fr ? 'Réservé : ' : 'Reserved: '}
                        <strong className="text-[#92400E]">{modalBalance.reserved}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {fr ? 'Transit : ' : 'Transit: '}
                        <strong>{modalBalance.inTransit}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {fr ? 'Quarantaine : ' : 'Quarantine: '}
                        <strong className="text-[#B91C1C]">{modalBalance.quarantine}</strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div
                        role="group"
                        aria-label={fr ? 'Périmètre des mouvements' : 'Movement scope'}
                        className="inline-flex items-center gap-1 p-1 bg-[#E6ECF2] rounded-md"
                      >
                        <button
                          type="button"
                          onClick={() => setHistoryScope('LOCATION')}
                          className={`px-2.5 py-1 text-[12px] font-semibold rounded whitespace-nowrap transition-colors ${
                            historyScope === 'LOCATION'
                              ? 'bg-white text-[#172B3E]'
                              : 'text-[#4B5E71] hover:text-[#172B3E]'
                          }`}
                        >
                          {selectedLoc}
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryScope('ALL')}
                          className={`px-2.5 py-1 text-[12px] font-semibold rounded whitespace-nowrap transition-colors ${
                            historyScope === 'ALL'
                              ? 'bg-white text-[#172B3E]'
                              : 'text-[#4B5E71] hover:text-[#172B3E]'
                          }`}
                        >
                          {fr ? `Tous sites (${partAllMovements.length})` : `All Sites (${partAllMovements.length})`}
                        </button>
                      </div>

                      {canExportInventoryCsv && partVisibleMovements.length > 0 && (
                        <button
                          type="button"
                          onClick={handleExportPartHistoryCsv}
                          className="erp-btn-secondary min-h-[40px] !py-1 !px-2.5 text-[12px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>CSV</span>
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="overflow-auto flex-1">
                    {partVisibleMovements.length === 0 ? (
                      <div className="py-12 px-6 text-center space-y-2">
                        <p className="text-[14px] font-medium text-[#172B3E]">
                          {historyScope === 'LOCATION'
                            ? fr
                              ? `Aucun mouvement de stock enregistré pour ${historyPart.sku} sur le site ${selectedLoc}.`
                              : `No stock movements recorded for ${historyPart.sku} at location ${selectedLoc}.`
                            : fr
                              ? `Aucun mouvement de stock récent enregistré pour ${historyPart.sku}.`
                              : `No recent stock movements recorded for ${historyPart.sku}.`}
                        </p>
                        <p className="text-[13px] text-[#4B5E71]">
                          {fr
                            ? 'Les réceptions fournisseurs, réservations, expéditions, ventes libérées et ajustements approuvés apparaîtront ici.'
                            : 'Supplier receipts, transfer reservations, dispatches, released sales, and approved stocktake adjustments will appear here.'}
                        </p>
                        {historyScope === 'LOCATION' && partAllMovements.length > 0 && (
                          <div className="pt-2">
                            <button
                              type="button"
                              onClick={() => setHistoryScope('ALL')}
                              className="erp-btn-secondary whitespace-nowrap"
                            >
                              {fr
                                ? `Voir les ${partAllMovements.length} mouvement(s) sur tous les sites`
                                : `View ${partAllMovements.length} movement(s) across all sites`}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <table className="erp-table">
                        <thead>
                          <tr>
                            <th>{fr ? 'Date (Douala)' : 'Date (Douala)'}</th>
                            <th>{fr ? 'Type' : 'Type'}</th>
                            <th>{fr ? 'Document / Autorisation' : 'Document / Auth'}</th>
                            <th>{fr ? 'Site' : 'Location'}</th>
                            <th>{fr ? 'Compartiment' : 'Bucket'}</th>
                            <th className="text-right">{fr ? 'Variation' : 'Qty Delta'}</th>
                            <th>{fr ? 'Acteur' : 'Actor'}</th>
                            {profile.canViewCostAndFinance && <th className="text-right">{fr ? 'Coût unit.' : 'Unit Cost'}</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {partVisibleMovements.map((m) => (
                            <tr key={m.id}>
                              <td className="tabular-nums whitespace-nowrap text-[12px]">
                                {formatDoualaDateTime(m.timestampIso, locale)}
                              </td>
                              <td className="font-medium text-[#172B3E] text-[12px] whitespace-nowrap">
                                {m.documentType}
                              </td>
                              <td className="text-[12px]">
                                <div className="font-semibold text-[#172B3E] tabular-nums">{m.documentRef}</div>
                                <div className="text-[#4B5E71] tabular-nums">{m.authorizationRef}</div>
                              </td>
                              <td className="font-medium tabular-nums">{m.locationCode}</td>
                              <td className="text-[12px] text-[#4B5E71]">{m.bucket}</td>
                              <td
                                className={`text-right tabular-nums font-bold ${
                                  m.signedQty > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                                }`}
                              >
                                {m.signedQty > 0 ? `+${m.signedQty}` : m.signedQty}
                              </td>
                              <td className="text-[12px]">
                                <div className="text-[#172B3E]">{m.actorName}</div>
                                <div className="text-[#4B5E71]">{m.actorRole}</div>
                              </td>
                              {profile.canViewCostAndFinance && (
                                <td className="text-right tabular-nums text-[12px]">
                                  {formatXaf(m.unitCostXaf, locale)}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-3 p-4 border-t border-[#D5DCE4] bg-white rounded-b-[8px]">
                    <span className="text-[12px] text-[#4B5E71] tabular-nums">
                      {fr
                        ? `${partVisibleMovements.length} mouvement(s) immuable(s) affiché(s)`
                        : `${partVisibleMovements.length} immutable movement(s) shown`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHistoryPart(null)}
                      className="erp-btn-primary whitespace-nowrap shrink-0"
                    >
                      {fr ? 'Fermer' : 'Close'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Inventory Details & Printable QR Label Drawer */}
          {detailPart && (() => {
            const locBal = OpesAutoEngine.getBalance(selectedLoc, detailPart.sku);
            const locOnHand = physicalOnHandQty(locBal);
            const locAvail = availableQty(locBal);
            const locThreshold = getLowStockThreshold(detailPart.minStock);
            const locOutOfStock = locOnHand === 0;
            const locLowStock = locOnHand < locThreshold;
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="inventory-detail-drawer-title"
                className="fixed inset-0 z-50 bg-[#172B3E]/45 flex justify-end"
                onClick={(e) => {
                  if (e.target === e.currentTarget) {
                    setDetailPart(null);
                  }
                }}
              >
                <div className="bg-white w-full max-w-2xl h-full overflow-y-auto p-6 border-l border-[#D5DCE4] flex flex-col gap-5">
                  <div className="flex items-start justify-between gap-4 border-b border-[#D5DCE4] pb-4">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          id="inventory-detail-drawer-title"
                          className="text-[18px] font-bold text-[#172B3E] tabular-nums"
                        >
                          {detailPart.sku} — {fr ? detailPart.nameFr : detailPart.nameEn}
                        </h2>
                        {locOutOfStock ? (
                          <StatusLabel tone="danger" label={fr ? 'Rupture' : 'Out of Stock'} />
                        ) : locLowStock ? (
                          <StatusLabel tone="warning" label={fr ? 'Stock bas' : 'Low Stock'} />
                        ) : (
                          <StatusLabel tone="success" label={fr ? 'Stock normal' : 'Healthy Stock'} />
                        )}
                      </div>
                      <p className="text-[13px] text-[#4B5E71]">
                        OEM {detailPart.oemRef} · MPN {detailPart.manufacturerRef} · {detailPart.brand} · {detailPart.category} · {detailPart.condition}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDetailPart(null)}
                      aria-label={fr ? 'Fermer les détails de stock' : 'Close inventory details'}
                      className="erp-btn-secondary min-h-[40px] !px-2.5 shrink-0"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Key Location & Technical Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-[13px]">
                    <div className="erp-panel-muted p-3">
                      <div className="text-[12px] text-[#4B5E71]">
                        {fr ? `Physique (${selectedLoc})` : `On Hand (${selectedLoc})`}
                      </div>
                      <div className="font-bold text-[18px] text-[#172B3E] tabular-nums mt-0.5">
                        {locOnHand} <span className="text-[12px] font-normal text-[#4B5E71]">/ {locThreshold} min</span>
                      </div>
                    </div>
                    <div className="erp-panel-muted p-3">
                      <div className="text-[12px] text-[#4B5E71]">
                        {fr ? `Disponible (${selectedLoc})` : `Available (${selectedLoc})`}
                      </div>
                      <div className="font-bold text-[18px] text-[#0F766E] tabular-nums mt-0.5">
                        {locAvail} {detailPart.baseUom}
                      </div>
                    </div>
                    <div className="erp-panel-muted p-3">
                      <div className="text-[12px] text-[#4B5E71]">{fr ? 'Casier / Emplacement' : 'Shelf Bin'}</div>
                      <div className="font-semibold text-[#172B3E] tabular-nums mt-1">{detailPart.shelfBin}</div>
                    </div>
                    <div className="erp-panel-muted p-3">
                      <div className="text-[12px] text-[#4B5E71]">{fr ? 'Code-barres EAN' : 'Barcode'}</div>
                      <div className="font-semibold text-[#172B3E] tabular-nums mt-1">{detailPart.barcode}</div>
                    </div>
                    <div className="erp-panel-muted p-3">
                      <div className="text-[12px] text-[#4B5E71]">{fr ? 'Min / Max Catalogue' : 'Catalog Min / Max'}</div>
                      <div className="font-semibold text-[#172B3E] tabular-nums mt-1">
                        {detailPart.minStock} / {detailPart.maxStock} {detailPart.baseUom}
                      </div>
                    </div>
                    {profile.canViewCostAndFinance ? (
                      <div className="erp-panel-muted p-3">
                        <div className="text-[12px] text-[#4B5E71]">{fr ? 'CMP Unitaire' : 'Unit WAC'}</div>
                        <div className="font-semibold text-[#172B3E] tabular-nums mt-1">
                          {formatXaf(detailPart.movingAvgCostXaf, locale)}
                        </div>
                      </div>
                    ) : (
                      <div className="erp-panel-muted p-3">
                        <div className="text-[12px] text-[#4B5E71]">{fr ? 'Tarif Détail' : 'Retail Price'}</div>
                        <div className="font-semibold text-[#0F766E] tabular-nums mt-1">
                          {formatXaf(detailPart.listPriceXaf, locale)}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Printable QR Code Label Generator */}
                  <SparePartQrLabelGenerator
                    part={detailPart}
                    locationCode={selectedLoc}
                    locale={locale}
                  />

                  {/* Multi-Site Stock Breakdown */}
                  <div className="space-y-2">
                    <h3 className="text-[14px] font-semibold text-[#172B3E]">
                      {fr
                        ? 'Stock multi-sites (5 Entrepôts & 3 Boutiques)'
                        : 'Multi-Site Stock Breakdown (5 Warehouses & 3 Shops)'}
                    </h3>
                    <div className="overflow-x-auto border border-[#D5DCE4] rounded-[8px]">
                      <table className="erp-table">
                        <thead>
                          <tr>
                            <th>{fr ? 'Site' : 'Location'}</th>
                            <th className="text-right">{fr ? 'Physique' : 'On Hand'}</th>
                            <th className="text-right">{fr ? 'Disponible' : 'Available'}</th>
                            <th className="text-right">{fr ? 'Réservé' : 'Reserved'}</th>
                            <th className="text-right">{fr ? 'Transit' : 'Transit'}</th>
                            <th className="text-right">{fr ? 'Quarantaine' : 'Quarantine'}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {state.locations.map((loc) => {
                            const lb = OpesAutoEngine.getBalance(loc.code, detailPart.sku);
                            const isCurrent = loc.code === selectedLoc;
                            return (
                              <tr key={loc.id} className={isCurrent ? 'bg-[#F0FDFA]' : undefined}>
                                <td>
                                  <span className="font-semibold text-[#172B3E] tabular-nums">{loc.code}</span>
                                  <span className="text-[12px] text-[#4B5E71] ml-1.5">
                                    {loc.name}
                                  </span>
                                </td>
                                <td className="text-right tabular-nums font-medium">{physicalOnHandQty(lb)}</td>
                                <td className="text-right tabular-nums font-semibold text-[#0F766E]">
                                  {availableQty(lb)}
                                </td>
                                <td className="text-right tabular-nums text-[#92400E]">{lb.reserved}</td>
                                <td className="text-right tabular-nums">{lb.inTransit}</td>
                                <td className="text-right tabular-nums text-[#B91C1C]">{lb.quarantine}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Drawer Footer */}
                  <div className="mt-auto pt-4 border-t border-[#D5DCE4] flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const target = detailPart;
                        setDetailPart(null);
                        setHistoryScope('LOCATION');
                        setHistoryPart(target);
                      }}
                      className="erp-btn-secondary inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <History className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{fr ? 'Voir l’historique des mouvements' : 'View Movement History'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailPart(null)}
                      className="erp-btn-primary whitespace-nowrap shrink-0"
                    >
                      {fr ? 'Fermer' : 'Close'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          <InventoryQrScannerModal
            open={qrScannerOpen}
            locale={locale}
            sampleSkus={sampleQrSkus}
            onClose={() => setQrScannerOpen(false)}
            onScanCode={(code) => handleQrCodeScanned(code)}
          />
        </div>
      )}

      {/* M06: TRANSFER REQUEST & INDEPENDENT MANAGER APPROVAL */}
      {activeSection === 'TRANSFERS' && (
        <div className="space-y-4">
          <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                <ArrowLeftRight className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>{fr ? 'Demandes de Transfert Inter-Sites & Réservation SoD' : 'Inter-Site Stock Transfers & Atomic Reservation'}</span>
              </div>
              <p className="text-[12px] text-[#4B5E71]">
                {fr
                  ? 'Le demandeur ne peut jamais auto-approuver son propre transfert (séparation des tâches).'
                  : 'Requesters can never self-approve their own transfer (enforced SoD).'}
              </p>
            </div>
            <button
              type="button"
              disabled={isOffline}
              onClick={() => setShowTransferModal(true)}
              className="erp-btn-primary inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{fr ? 'Nouveau Transfert Inter-Sites' : 'New Transfer Request'}</span>
            </button>
          </div>

          <QuickPopupModal
            open={showTransferModal}
            size="lg"
            locale={locale}
            title={fr ? 'Nouvelle Demande de Transfert Inter-Sites' : 'New Inter-Site Stock Transfer Request'}
            subtitle={fr ? 'Soumettez le mouvement vers la file d’approbation SoD et réservation atomique.' : 'Submits to manager SoD approval and atomic stock reservation.'}
            submitLabel={fr ? 'Soumettre la demande' : 'Submit Transfer Request'}
            onClose={() => setShowTransferModal(false)}
            onSubmit={handleRequestTransfer}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Site Source' : 'Source'}</span>
                <select value={reqSrc} onChange={(e) => setReqSrc(e.target.value)} className="erp-input w-full">
                  {state.locations.map((l) => (
                    <option key={l.id} value={l.code}>{l.code} ({l.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Site Destination' : 'Destination'}</span>
                <select value={reqDst} onChange={(e) => setReqDst(e.target.value)} className="erp-input w-full">
                  {state.locations.map((l) => (
                    <option key={l.id} value={l.code}>{l.code} ({l.type})</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="font-medium text-[#172B3E]">SKU</span>
                <select value={reqSku} onChange={(e) => setReqSku(e.target.value)} className="erp-input w-full">
                  {state.parts.slice(0, 40).map((p) => (
                    <option key={p.sku} value={p.sku}>
                      {p.sku} — {fr ? p.nameFr : p.nameEn} (dispo {reqSrc}: {availableQty(OpesAutoEngine.getBalance(reqSrc, p.sku))})
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Quantité demandée' : 'Requested Qty'}</span>
                <input type="number" min={1} value={reqQty} onChange={(e) => setReqQty(e.target.value)} className="erp-input w-full tabular-nums" required />
              </label>
              <label className="space-y-1">
                <span className="font-medium text-[#172B3E]">{fr ? 'Motif du transfert' : 'Reason'}</span>
                <input value={reqReason} onChange={(e) => setReqReason(e.target.value)} className="erp-input w-full" required />
              </label>
            </div>
          </QuickPopupModal>

          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E]">
              {fr ? '2. File d’approbation & réservation atomique (Responsable Stock)' : '2. Manager Approval & Atomic Reservation Queue'}
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Réf.' : 'Ref.'}</th>
                    <th>{fr ? 'Source → Dest.' : 'Source → Dest.'}</th>
                    <th>SKU</th>
                    <th className="text-right">{fr ? 'Demandé' : 'Req.'}</th>
                    <th className="text-right">{fr ? 'Approuvé' : 'Appr.'}</th>
                    <th>{fr ? 'Initiateur / Valideur' : 'Maker / Checker'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                    <th className="text-right">{fr ? 'Validation' : 'Approve'}</th>
                  </tr>
                </thead>
                <tbody>
                  {branchTransfers.map((trf) => (
                    <tr key={trf.id}>
                      <td className="font-semibold tabular-nums">
                        <button
                          type="button"
                          onClick={() => setSelectedTransfer(trf)}
                          className="text-[#172B3E] hover:text-[#0F766E] underline font-semibold text-left"
                        >
                          {trf.reference}
                        </button>
                        <div className="text-[11px] font-normal text-[#4B5E71]">v{trf.version}</div>
                      </td>
                      <td className="font-medium">
                        {trf.sourceLocationCode} → {trf.destinationLocationCode}
                      </td>
                      <td className="tabular-nums">
                        {trf.sku}
                        <div className="text-[11px] text-[#4B5E71] max-w-[180px] truncate">{trf.partName}</div>
                      </td>
                      <td className="text-right tabular-nums">{trf.requestedQty}</td>
                      <td className="text-right tabular-nums font-semibold">{trf.approvedQty}</td>
                      <td className="text-[12px]">
                        <div>{trf.requesterName}</div>
                        <div className="text-[#4B5E71]">{trf.approverName || (fr ? 'En attente' : 'Pending')}</div>
                      </td>
                      <td>
                        <StatusLabel
                          tone={
                            trf.status === 'RECEIVED_OK' || trf.status === 'RESOLVED_CLOSED'
                              ? 'success'
                              : trf.status === 'DISCREPANCY_OPEN'
                                ? 'danger'
                                : 'warning'
                          }
                          label={trf.status}
                        />
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          {onOpenDocument && (
                            <button
                              type="button"
                              onClick={() => openTransferDoc(trf, 'TRANSFER_SLIP')}
                              className="erp-btn-secondary min-h-[40px] px-2.5 text-[12px] inline-flex items-center gap-1"
                              title={fr ? 'Bordereau de transfert' : 'Transfer Slip'}
                            >
                              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          )}
                          {trf.status === 'SUBMITTED' ? (
                            <div className="inline-flex items-center gap-2">
                              <input
                                type="number"
                                min={1}
                                max={trf.requestedQty}
                                value={approveQtyMap[trf.id] ?? String(trf.requestedQty)}
                                onChange={(e) => setApproveQtyMap({ ...approveQtyMap, [trf.id]: e.target.value })}
                                className="erp-input min-h-[40px] w-16 text-right tabular-nums !py-1"
                                aria-label="Approved quantity"
                              />
                              <button
                                type="button"
                                disabled={!profile.canApproveTransfer || isOffline}
                                title={isOffline ? t(locale, 'offlineBlockedLabel') : ''}
                                onClick={() => handleApproveTransfer(trf.id, trf.requestedQty, trf.version)}
                                className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px] inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{fr ? 'Approuver & Réserver' : 'Approve & Reserve'}</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-[12px] text-[#4B5E71]">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {branchTransfers.length === 0 && (
                <div className="pt-3">
                  <EmptyState
                    title={fr ? 'Aucun transfert sur cette agence' : 'No stock transfers in this branch'}
                    description={fr ? 'Créez une demande de transfert inter-sites ci-dessus.' : 'Submit a new inter-site transfer request above.'}
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* M07: DISPATCH, INDEPENDENT RECEIPT & DISCREPANCY RESOLUTION */}
      {activeSection === 'DISPATCH' && (
        <div className="space-y-6">
          {/* Warehouse Picking & Dispatch */}
          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? '1. Expédition Entrepôt (Transferts Approuvés & Réservés)' : '1. Warehouse Dispatch (Approved & Reserved Transfers)'}</span>
            </h2>
            {branchTransfers.filter((t) => t.status === 'APPROVED_RESERVED').length === 0 ? (
              <p className="text-[13px] text-[#4B5E71]">
                {fr ? `Aucun transfert en attente d’expédition pour ${activeBranch.code}.` : `No approved transfers awaiting dispatch for ${activeBranch.code}.`}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="erp-table">
                  <thead>
                    <tr>
                      <th>{fr ? 'Réf.' : 'Ref.'}</th>
                      <th>{fr ? 'Trajet' : 'Route'}</th>
                      <th>SKU</th>
                      <th className="text-right">{fr ? 'Qté réservée' : 'Reserved Qty'}</th>
                      <th>{fr ? 'Approuvé par' : 'Approved By'}</th>
                      <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchTransfers
                      .filter((t) => t.status === 'APPROVED_RESERVED')
                      .map((trf) => (
                        <tr key={trf.id}>
                          <td className="font-semibold tabular-nums">{trf.reference}</td>
                          <td>{trf.sourceLocationCode} → {trf.destinationLocationCode}</td>
                          <td className="tabular-nums">{trf.sku}</td>
                          <td className="text-right font-semibold tabular-nums">{trf.approvedQty}</td>
                          <td>{trf.approverName}</td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              {onOpenDocument && (
                                <button
                                  type="button"
                                  onClick={() => openTransferDoc(trf, 'PICK_LIST')}
                                  className="erp-btn-secondary min-h-[40px] px-2.5 text-[12px] inline-flex items-center gap-1"
                                >
                                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Pick</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={!profile.canDispatchTransfer || isOffline}
                                onClick={() => handleDispatch(trf.id, trf.version)}
                                className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                              >
                                {fr ? 'Expédier en transit' : 'Dispatch to Transit'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Independent Destination Receipt Confirmation */}
          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
              <span>{fr ? '2. Réception indépendante (Bon + Avarié + Manquant = Expédié)' : '2. Independent Receipt Confirmation (Good + Damaged + Missing = Dispatched)'}</span>
            </h2>
            {branchTransfers.filter((t) => t.status === 'DISPATCHED_IN_TRANSIT').length === 0 ? (
              <p className="text-[13px] text-[#4B5E71]">
                {fr ? `Aucun colis en transit en attente de réception pour ${activeBranch.code}.` : `No shipments currently in transit for ${activeBranch.code}.`}
              </p>
            ) : (
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'Réf.' : 'Ref.'}</th>
                        <th>{fr ? 'Trajet' : 'Route'}</th>
                        <th>SKU</th>
                        <th className="text-right">{fr ? 'Expédié' : 'Dispatched'}</th>
                        <th>{fr ? 'Expéditeur' : 'Dispatcher'}</th>
                        <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branchTransfers
                        .filter((t) => t.status === 'DISPATCHED_IN_TRANSIT')
                        .map((trf) => (
                          <tr key={trf.id}>
                            <td className="font-semibold tabular-nums">
                              <button type="button" onClick={() => setSelectedTransfer(trf)} className="text-[#172B3E] hover:text-[#0F766E] underline">
                                {trf.reference}
                              </button>
                            </td>
                            <td>{trf.sourceLocationCode} → {trf.destinationLocationCode}</td>
                            <td className="tabular-nums">{trf.sku}</td>
                            <td className="text-right font-semibold tabular-nums">{trf.dispatchedQty}</td>
                            <td className="text-[12px] text-[#4B5E71]">{trf.dispatcherName}</td>
                            <td className="text-right">
                              <div className="inline-flex items-center justify-end gap-2">
                                {onOpenDocument && (
                                  <button
                                    type="button"
                                    onClick={() => openTransferDoc(trf, 'DELIVERY_NOTE')}
                                    className="erp-btn-secondary min-h-[40px] px-2.5 text-xs"
                                    title={fr ? 'Bon de livraison' : 'Delivery Note'}
                                  >
                                    <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={!profile.canConfirmReceipt || isOffline}
                                  onClick={() => openReceiptPopup(trf)}
                                  className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px]"
                                >
                                  {fr ? 'Contrôler & Réceptionner...' : 'Inspect & Confirm Receipt...'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
            )}
          </section>

          {/* Discrepancy & Quarantine Resolution Queue */}
          <section className="erp-panel p-4 space-y-3">
            <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#B91C1C]" aria-hidden="true" />
              <span>{fr ? '3. Dossiers d’écarts & Quarantaine (Validation indépendante)' : '3. Discrepancy & Quarantine Resolution Queue'}</span>
            </h2>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Transfert' : 'Transfer'}</th>
                    <th>SKU</th>
                    <th>{fr ? 'Détail (Exp / Bon / Quar / Manq)' : 'Split (Sent / Good / Quar / Miss)'}</th>
                    <th>{fr ? 'Preuve & Déclarant' : 'Evidence & Reporter'}</th>
                    <th>{fr ? 'Statut' : 'Status'}</th>
                    <th className="text-right">{fr ? 'Résolution' : 'Resolution'}</th>
                  </tr>
                </thead>
                <tbody>
                  {branchDiscrepancies.map((d) => (
                    <tr key={d.id}>
                      <td className="font-semibold tabular-nums">{d.transferRef}</td>
                      <td className="tabular-nums">{d.sku}</td>
                      <td className="tabular-nums">
                        {d.dispatchedQty} / <span className="text-[#15803D]">{d.goodQty}</span> /{' '}
                        <span className="text-[#92400E]">{d.damagedQty}</span> /{' '}
                        <span className="text-[#B91C1C] font-semibold">{d.missingQty}</span>
                      </td>
                      <td className="text-[12px]">
                        <div>{d.evidenceNote}</div>
                        <div className="text-[#4B5E71]">{d.reportedByName}</div>
                      </td>
                      <td>
                        <StatusLabel tone={d.status === 'RESOLVED' ? 'success' : 'danger'} label={d.status} />
                        {d.glJournalNo && <div className="text-[11px] text-[#4B5E71] tabular-nums">GL: {d.glJournalNo}</div>}
                      </td>
                      <td className="text-right">
                        {d.status === 'OPEN' ? (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={!profile.canApproveAdjustment || isOffline}
                              onClick={() => handleResolveDiscrepancy(d.id, 'RETURN_TO_SOURCE')}
                              className="erp-btn-secondary min-h-[40px] !py-1 !px-2.5 text-[12px]"
                            >
                              {fr ? 'Retour source' : 'Return to Source'}
                            </button>
                            <button
                              type="button"
                              disabled={!profile.canApproveAdjustment || isOffline}
                              onClick={() => handleResolveDiscrepancy(d.id, 'WRITE_OFF_LOSS')}
                              className="erp-btn-danger min-h-[40px] !py-1 !px-2.5 text-[12px]"
                            >
                              {fr ? 'Passer en perte (GL 658)' : 'Write-off Loss (GL 658)'}
                            </button>
                            <button
                              type="button"
                              disabled={!profile.canApproveAdjustment || isOffline}
                              onClick={() => handleResolveDiscrepancy(d.id, 'RECOVERED_LATE')}
                              className="erp-btn-secondary min-h-[40px] !py-1 !px-2.5 text-[12px]"
                            >
                              {fr ? 'Retrouvé' : 'Recovered'}
                            </button>
                          </div>
                        ) : (
                          <span className="text-[12px] text-[#4B5E71]">{d.resolutionAction} ({d.resolvedByName})</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {branchTransfers.length === 0 && (
                <div className="pt-3">
                  <EmptyState
                    title={fr ? 'Aucun transfert sur cette agence' : 'No stock transfers in this branch'}
                    description={fr ? 'Créez une demande de transfert inter-sites ci-dessus.' : 'Submit a new inter-site transfer request above.'}
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* M08: PERIODIC INVENTORY AUDIT (SPOT CHECK) & BLIND STOCKTAKE */}
      {activeSection === 'STOCKTAKE' && (
        <div className="space-y-5">
          <div
            role="tablist"
            aria-label={fr ? 'Modes d’audit d’inventaire' : 'Inventory Audit Modes'}
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E6ECF2] rounded-[8px]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={stocktakeTab === 'AUDIT'}
              onClick={() => setStocktakeTab('AUDIT')}
              className={`px-3.5 py-2 text-[13px] font-semibold rounded-[6px] whitespace-nowrap transition-colors ${
                stocktakeTab === 'AUDIT'
                  ? 'bg-white text-[#172B3E]'
                  : 'text-[#4B5E71] hover:text-[#172B3E]'
              }`}
            >
              {fr
                ? `Audit d’inventaire — Contrôle ponctuel (${branchAuditSessions.length})`
                : `Inventory Audit — Spot Check (${branchAuditSessions.length})`}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={stocktakeTab === 'BLIND_SINGLE'}
              onClick={() => setStocktakeTab('BLIND_SINGLE')}
              className={`px-3.5 py-2 text-[13px] font-semibold rounded-[6px] whitespace-nowrap transition-colors ${
                stocktakeTab === 'BLIND_SINGLE'
                  ? 'bg-white text-[#172B3E]'
                  : 'text-[#4B5E71] hover:text-[#172B3E]'
              }`}
            >
              {fr
                ? `Comptage aveugle unitaire & Approbations (${branchStockCounts.filter((c) => c.status === 'SUBMITTED_BLIND').length})`
                : `Single-SKU Blind Count & Approvals (${branchStockCounts.filter((c) => c.status === 'SUBMITTED_BLIND').length})`}
            </button>
          </div>

          {stocktakeTab === 'AUDIT' ? (
            <InventoryAuditWorkspace role={role} locale={locale} isOffline={isOffline} />
          ) : (
            <div className="space-y-4">
              <div className="erp-panel p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[15px] font-semibold text-[#172B3E] flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                    <span>{fr ? 'Comptage Physique Aveugle Unitaire (Solde Masqué)' : 'Single-SKU Blind Physical Count'}</span>
                  </div>
                  <p className="text-[12px] text-[#4B5E71]">
                    {fr ? 'Le solde théorique reste caché pendant le comptage ; tout écart passe en approbation SoD.' : 'Theoretical balance stays blind during counting; variances route to SoD approval.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => setShowBlindCountModal(true)}
                  className="erp-btn-primary inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>{fr ? 'Saisir Comptage Aveugle' : 'Submit Blind Count'}</span>
                </button>
              </div>

              <QuickPopupModal
                open={showBlindCountModal}
                size="lg"
                locale={locale}
                title={fr ? 'Saisir Comptage Physique Aveugle' : 'Submit Blind Physical Stock Count'}
                submitLabel={fr ? 'Enregistrer comptage aveugle' : 'Submit Blind Count'}
                onClose={() => setShowBlindCountModal(false)}
                onSubmit={handleBlindCount}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">{fr ? `Site (${activeBranch.code})` : `Location (${activeBranch.code})`}</span>
                    <select value={countLoc} onChange={(e) => setCountLoc(e.target.value)} className="erp-input w-full">
                      {branchLocations.map((l) => (
                        <option key={l.id} value={l.code}>{l.code} — {l.type}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">SKU</span>
                    <select value={countSku} onChange={(e) => setCountSku(e.target.value)} className="erp-input w-full">
                      {state.parts.slice(0, 40).map((p) => (
                        <option key={p.sku} value={p.sku}>{p.sku} — {fr ? p.nameFr : p.nameEn}</option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">{fr ? 'Quantité physique comptée' : 'Physical Counted Qty'}</span>
                    <input type="number" min={0} value={countQty} onChange={(e) => setCountQty(e.target.value)} className="erp-input w-full tabular-nums" required />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#172B3E]">{fr ? 'Motif / Zone' : 'Reason / Bin'}</span>
                    <input value={countReason} onChange={(e) => setCountReason(e.target.value)} className="erp-input w-full" required />
                  </label>
                </div>
              </QuickPopupModal>

              <section className="erp-panel p-4 space-y-3">
                <h2 className="text-[16px] font-semibold text-[#172B3E]">
                  {fr ? 'Écarts d’inventaire en attente d’approbation indépendante' : 'Stocktake Variances Awaiting Independent Approval'}
                </h2>
                <div className="overflow-x-auto">
                  <table className="erp-table">
                    <thead>
                      <tr>
                        <th>{fr ? 'Réf.' : 'Ref.'}</th>
                        <th>{fr ? 'Site / SKU' : 'Site / SKU'}</th>
                        <th className="text-right">{fr ? 'Théorique' : 'Snapshot'}</th>
                        <th className="text-right">{fr ? 'Compté' : 'Counted'}</th>
                        <th className="text-right">{fr ? 'Écart' : 'Delta'}</th>
                        <th>{fr ? 'Compteur' : 'Counter'}</th>
                        <th>{fr ? 'Statut' : 'Status'}</th>
                        <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branchStockCounts.map((c) => (
                        <tr key={c.id}>
                          <td className="font-semibold tabular-nums">{c.reference}</td>
                          <td className="tabular-nums">{c.locationCode} · {c.sku}</td>
                          <td className="text-right tabular-nums">
                            {profile.canApproveAdjustment ? c.systemSnapshotQty : fr ? 'Masqué' : 'Blind'}
                          </td>
                          <td className="text-right tabular-nums font-semibold">{c.physicalCountedQty}</td>
                          <td
                            className={`text-right tabular-nums font-bold ${
                              c.deltaQty === 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                            }`}
                          >
                            {profile.canApproveAdjustment ? (c.deltaQty >= 0 ? `+${c.deltaQty}` : c.deltaQty) : '—'}
                          </td>
                          <td>{c.countedByName}</td>
                          <td>
                            <StatusLabel
                              tone={
                                c.status === 'APPROVED_POSTED'
                                  ? 'success'
                                  : c.status === 'REJECTED'
                                    ? 'danger'
                                    : 'warning'
                              }
                              label={c.status}
                            />
                          </td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onOpenDocument && (
                                <button
                                  type="button"
                                  onClick={() => openStocktakeDoc(c)}
                                  className="erp-btn-secondary min-h-[40px] px-2.5 text-[12px]"
                                  title={fr ? 'Feuille inventaire' : 'Stocktake Sheet'}
                                >
                                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                              {c.status === 'SUBMITTED_BLIND' ? (
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    disabled={!profile.canApproveAdjustment || isOffline}
                                    onClick={() => handleApproveCount(c.id)}
                                    className="erp-btn-primary min-h-[40px] !py-1 !px-3 text-[12px] whitespace-nowrap"
                                  >
                                    {fr ? 'Approuver' : 'Approve'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!profile.canApproveAdjustment || isOffline}
                                    onClick={() => {
                                      const res = OpesAutoEngine.rejectStockCountAdjustment({
                                        role,
                                        isOffline,
                                        countId: c.id,
                                        reason: fr ? 'Recomptage requis' : 'Recount required',
                                      });
                                      setFeedback({ tone: res.ok ? 'warning' : 'danger', text: res.message });
                                    }}
                                    className="erp-btn-secondary min-h-[40px] !py-1 !px-2.5 text-[12px] whitespace-nowrap"
                                  >
                                    {fr ? 'Rejeter' : 'Reject'}
                                  </button>
                                </div>
                              ) : (
                                <span className="text-[12px] text-[#4B5E71]">{c.approvedByName}</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {/* M19: MIN-MAX REPLENISHMENT & FORECASTING */}
      {activeSection === 'REPLENISHMENT' && (
        <div className="space-y-6">
          {ALERT_ELIGIBLE_ROLES.includes(role) && (
            <CriticalLowStockAlertsPanel role={role} locale={locale} isOffline={isOffline} />
          )}
          <section className="erp-panel p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#EAEEF3] pb-3">
              <h2 className="text-[16px] font-semibold text-[#172B3E] flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-[#0F766E]" aria-hidden="true" />
                <span>
                  {fr
                    ? `Prévisions & Réapprovisionnement Min/Max — Agence ${activeBranch.code} (${branchLocations.map((l) => l.code).join(', ')})`
                    : `Min-Max Replenishment & Forecasting — Branch ${activeBranch.code} (${branchLocations.map((l) => l.code).join(', ')})`}
                </span>
              </h2>
              <span className="text-[12px] text-[#4B5E71] tabular-nums">
                {replenishmentAlerts.length} {fr ? 'suggestions' : 'suggestions'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="erp-table">
                <thead>
                  <tr>
                    <th>{fr ? 'Site' : 'Location'}</th>
                    <th>SKU</th>
                    <th>{fr ? 'Article' : 'Part'}</th>
                    <th className="text-right">{fr ? 'Dispo + Transit' : 'Avail + Transit'}</th>
                    <th className="text-right">{fr ? 'Min / Max' : 'Min / Max'}</th>
                    <th className="text-right">{fr ? 'Qté suggérée' : 'Suggested Qty'}</th>
                    <th className="text-right">{fr ? 'Action' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {replenishmentAlerts.slice(0, 25).map((a) => (
                    <tr key={`${a.locationCode}-${a.sku}`}>
                      <td>
                        <div className="font-semibold">{a.locationCode}</div>
                        <div className="text-[11px] text-[#4B5E71]">{a.locationType}</div>
                      </td>
                      <td className="tabular-nums">{a.sku}</td>
                      <td>{a.name}</td>
                      <td className="text-right tabular-nums text-[#B91C1C] font-semibold">
                        {a.avail} (+{a.inTransit})
                      </td>
                      <td className="text-right tabular-nums">{a.minStock} / {a.maxStock}</td>
                      <td className="text-right tabular-nums font-bold text-[#0F766E]">{a.suggestedQty}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => {
                            const res = OpesAutoEngine.executeReplenishmentSuggestion({
                              role,
                              isOffline,
                              locationCode: a.locationCode,
                              sku: a.sku,
                              suggestedQty: a.suggestedQty,
                            });
                            setFeedback({ tone: res.ok ? 'success' : 'danger', text: res.message });
                          }}
                          className="erp-btn-secondary min-h-[40px] !py-1 !px-3 text-[12px]"
                        >
                          {a.locationType === 'SHOP'
                            ? fr
                              ? 'Créer demande transfert'
                              : 'Create Transfer Request'
                            : fr
                              ? 'Créer PO fournisseur'
                              : 'Draft Supplier PO'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {branchTransfers.length === 0 && (
                <div className="pt-3">
                  <EmptyState
                    title={fr ? 'Aucun transfert sur cette agence' : 'No stock transfers in this branch'}
                    description={fr ? 'Créez une demande de transfert inter-sites ci-dessus.' : 'Submit a new inter-site transfer request above.'}
                  />
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Popup Modal: Independent Transfer Receipt Inspection (M07) */}
      <QuickPopupModal
        open={!!receiptModalTrf}
        size="lg"
        locale={locale}
        title={fr ? `Contrôle & Réception — ${receiptModalTrf?.reference || ''}` : `Inspect & Confirm Receipt — ${receiptModalTrf?.reference || ''}`}
        subtitle={receiptModalTrf ? `${receiptModalTrf.sourceLocationCode} → ${receiptModalTrf.destinationLocationCode} · ${receiptModalTrf.sku} (${receiptModalTrf.dispatchedQty} u.)` : undefined}
        submitLabel={fr ? 'Confirmer Réception Indépendante' : 'Confirm Independent Receipt'}
        onClose={() => setReceiptModalTrf(null)}
        onSubmit={handleConfirmReceiptModal}
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[13px]">
          <label className="space-y-1">
            <span className="font-semibold text-[#15803D]">{fr ? 'Qté conforme (Vendable)' : 'Good Qty (Sellable)'}</span>
            <input
              type="number"
              min={0}
              max={receiptModalTrf?.dispatchedQty}
              value={modalGoodQty}
              onChange={(e) => setModalGoodQty(e.target.value)}
              className="erp-input w-full tabular-nums"
              required
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#92400E]">{fr ? 'Qté avariée (Quarantaine)' : 'Damaged (Quarantine)'}</span>
            <input
              type="number"
              min={0}
              max={receiptModalTrf?.dispatchedQty}
              value={modalDamagedQty}
              onChange={(e) => setModalDamagedQty(e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-[#B91C1C]">{fr ? 'Qté manquante' : 'Missing Qty'}</span>
            <input
              type="number"
              min={0}
              max={receiptModalTrf?.dispatchedQty}
              value={modalMissingQty}
              onChange={(e) => setModalMissingQty(e.target.value)}
              className="erp-input w-full tabular-nums"
            />
          </label>
          <label className="space-y-1 sm:col-span-3">
            <span className="font-semibold text-[#172B3E]">{fr ? 'Preuve / Observation (requis si écart > 0)' : 'Evidence Note (required if variance > 0)'}</span>
            <input
              value={modalEvidenceNote}
              onChange={(e) => setModalEvidenceNote(e.target.value)}
              placeholder={fr ? 'Ex: scellé intact / carton percé' : 'e.g. seal intact / torn box'}
              className="erp-input w-full"
            />
          </label>
        </div>
      </QuickPopupModal>

      {/* Unified Transfer & Discrepancy 360° Slide-Over Drawer */}
      <SlideOverDrawer
        open={!!selectedTransfer}
        title={selectedTransfer ? `${selectedTransfer.reference} · ${selectedTransfer.sourceLocationCode} → ${selectedTransfer.destinationLocationCode}` : ''}
        subtitle={selectedTransfer ? `${selectedTransfer.sku} — ${selectedTransfer.partName} (v${selectedTransfer.version})` : undefined}
        onClose={() => setSelectedTransfer(null)}
        footer={
          selectedTransfer && (
            <>
              {selectedTransfer.status === 'SUBMITTED' && profile.canApproveTransfer && (
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => handleApproveTransfer(selectedTransfer.id, selectedTransfer.requestedQty, selectedTransfer.version)}
                  className="erp-btn-primary text-xs"
                >
                  {fr ? 'Approuver & Réserver' : 'Approve & Reserve'}
                </button>
              )}
              {selectedTransfer.status === 'APPROVED_RESERVED' && profile.canDispatchTransfer && (
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => handleDispatch(selectedTransfer.id, selectedTransfer.version)}
                  className="erp-btn-primary text-xs"
                >
                  {fr ? 'Expédier en Transit' : 'Dispatch to Transit'}
                </button>
              )}
              {selectedTransfer.status === 'DISPATCHED_IN_TRANSIT' && profile.canConfirmReceipt && (
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => openReceiptPopup(selectedTransfer)}
                  className="erp-btn-primary text-xs"
                >
                  {fr ? 'Contrôler & Réceptionner' : 'Inspect & Confirm Receipt'}
                </button>
              )}
              {onOpenDocument && (
                <>
                  <button type="button" onClick={() => openTransferDoc(selectedTransfer, 'TRANSFER_SLIP')} className="erp-btn-secondary text-xs inline-flex items-center gap-1">
                    <Printer className="w-3.5 h-3.5" />
                    <span>{fr ? 'Bordereau' : 'Slip'}</span>
                  </button>
                  <button type="button" onClick={() => openTransferDoc(selectedTransfer, 'PICK_LIST')} className="erp-btn-secondary text-xs inline-flex items-center gap-1">
                    <Printer className="w-3.5 h-3.5" />
                    <span>Pick List</span>
                  </button>
                  <button type="button" onClick={() => openTransferDoc(selectedTransfer, 'DELIVERY_NOTE')} className="erp-btn-secondary text-xs inline-flex items-center gap-1">
                    <Printer className="w-3.5 h-3.5" />
                    <span>{fr ? 'BL' : 'DN'}</span>
                  </button>
                </>
              )}
            </>
          )
        }
      >
        {selectedTransfer && (
          <div className="space-y-4">
            <JourneyStepper
              title={fr ? 'Traçabilité & Garde de Stock (SoD)' : 'Custody & SoD Progression'}
              steps={[
                { id: 'REQ', label: fr ? '1. Demandé' : '1. Requested', status: 'done' },
                { id: 'APP', label: fr ? '2. Réservé SoD' : '2. Reserved', status: selectedTransfer.approverName ? 'done' : 'active' },
                { id: 'DSP', label: fr ? '3. Expédié' : '3. Dispatched', status: selectedTransfer.dispatcherName ? 'done' : selectedTransfer.status === 'APPROVED_RESERVED' ? 'active' : 'pending' },
                { id: 'RCV', label: fr ? '4. Réceptionné' : '4. Received', status: selectedTransfer.receiverName ? (selectedTransfer.status === 'DISCREPANCY_OPEN' ? 'blocked' : 'done') : selectedTransfer.status === 'DISPATCHED_IN_TRANSIT' ? 'active' : 'pending' },
                { id: 'CLS', label: fr ? '5. Clôturé' : '5. Closed', status: selectedTransfer.status === 'RECEIVED_OK' || selectedTransfer.status === 'RESOLVED_CLOSED' ? 'done' : 'pending' },
              ]}
            />
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="erp-panel-muted p-3">
                <div className="text-[#4B5E71]">{fr ? 'Statut' : 'Status'}</div>
                <div className="mt-1"><StatusLabel tone={selectedTransfer.status === 'DISCREPANCY_OPEN' ? 'danger' : 'info'} label={selectedTransfer.status} /></div>
              </div>
              <div className="erp-panel-muted p-3 tabular-nums">
                <div className="text-[#4B5E71]">{fr ? 'Coût unitaire CMP' : 'Unit WAC Cost'}</div>
                <div className="font-bold text-[#172B3E] mt-1">{formatXaf(selectedTransfer.unitCostSnapshotXaf, locale)}</div>
              </div>
              <div className="erp-panel-muted p-3 tabular-nums">
                <div className="text-[#4B5E71]">{fr ? 'Demandé / Approuvé / Expédié' : 'Req / Appr / Sent'}</div>
                <div className="font-bold text-[#172B3E] mt-1">
                  {selectedTransfer.requestedQty} / {selectedTransfer.approvedQty} / {selectedTransfer.dispatchedQty}
                </div>
              </div>
              <div className="erp-panel-muted p-3 tabular-nums">
                <div className="text-[#4B5E71]">{fr ? 'Reçu Bon / Avarié / Manq.' : 'Good / Dam / Miss'}</div>
                <div className="font-bold text-[#172B3E] mt-1">
                  {selectedTransfer.receivedGoodQty} / {selectedTransfer.receivedDamagedQty} / {selectedTransfer.receivedMissingQty}
                </div>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="font-semibold text-[#172B3E]">{fr ? 'Chaîne de responsabilité (SoD)' : 'Custody & SoD Chain'}</div>
              <div className="erp-panel p-3 space-y-1.5 text-[#4B5E71]">
                <div>1. {fr ? 'Demandeur' : 'Requester'}: <strong className="text-[#172B3E]">{selectedTransfer.requesterName}</strong></div>
                <div>2. {fr ? 'Approbateur' : 'Approver'}: <strong className="text-[#172B3E]">{selectedTransfer.approverName || '—'}</strong></div>
                <div>3. {fr ? 'Expéditeur' : 'Dispatcher'}: <strong className="text-[#172B3E]">{selectedTransfer.dispatcherName || '—'}</strong></div>
                <div>4. {fr ? 'Réceptionnaire' : 'Receiver'}: <strong className="text-[#172B3E]">{selectedTransfer.receiverName || '—'}</strong></div>
                <div>5. {fr ? 'Motif' : 'Reason'}: <strong className="text-[#172B3E]">{selectedTransfer.reason}</strong></div>
              </div>
            </div>
          </div>
        )}
      </SlideOverDrawer>
    </div>
  );
};
