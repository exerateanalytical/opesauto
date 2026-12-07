import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { TOKENS, MobileLocale } from '../theme/tokens';
import {
  approveSaleReleaseMobile,
  approveTransferMobile,
  confirmReceiptMobile,
  dispatchTransferMobile,
  enqueueOfflineOp,
  getLastSyncTimestamp,
  loadOfflineQueue,
  QueuedOfflineAutoOp,
  requestTransferMobile,
  resolveQuarantinedConflict,
  searchCatalogMobile,
  submitLeaveRequestMobile,
  syncOfflineQueueToServer,
} from '../api/client';

const DEVICE_ID = 'EXPO-MOBILE-WH1-01';

const MobileBarcodeScanner: React.FC<{
  fr: boolean;
  labelFr: string;
  labelEn: string;
  onScanned: (data: string) => void;
  onDenied: () => void;
}> = ({ fr, labelFr, labelEn, onScanned, onDenied }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [open, setOpen] = useState(false);

  const handleToggle = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        onDenied();
        return;
      }
    }
    setOpen((prev) => !prev);
  };

  return (
    <View style={{ gap: 8 }}>
      <Pressable accessibilityRole="button" onPress={() => void handleToggle()} style={styles.secondaryBtn}>
        <Text style={styles.secondaryBtnText}>
          {open ? (fr ? 'Fermer Caméra Code-barres' : 'Close Barcode Camera') : fr ? labelFr : labelEn}
        </Text>
      </Pressable>
      {open && permission?.granted && (
        <View style={styles.cameraFrame}>
          <CameraView
            style={styles.camera}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'ean13'] }}
            onBarcodeScanned={({ data }) => {
              setOpen(false);
              onScanned(data);
            }}
          />
        </View>
      )}
    </View>
  );
};

export const StockSearchAndTransferMobileScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const fr = locale === 'fr-CM';
  const [query, setQuery] = useState('OA-0001');
  const [sourceLoc, setSourceLoc] = useState('WH1');
  const [destLoc, setDestLoc] = useState('SH1');
  const [qty, setQty] = useState('3');
  const [reason, setReason] = useState('Réassort comptoir Akwa');
  const [approveId, setApproveId] = useState('TRF-2026-0001');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleSearch = async () => {
    if (isOffline) {
      setFeedback(
        fr
          ? 'Hors-ligne : le stock réseau n’est pas synchronisé en temps réel. Utilisez uniquement vos allocations locales signées.'
          : 'Offline: network-wide stock is stale. Rely only on locally signed stock grants.'
      );
      return;
    }
    try {
      const results = await searchCatalogMobile(query.trim());
      setFeedback(
        fr
          ? `Recherche serveur : ${Array.isArray(results) ? results.length : 0} référence(s) trouvée(s) pour « ${query} ».`
          : `Server search: ${Array.isArray(results) ? results.length : 0} matching part(s) for "${query}".`
      );
    } catch (err) {
      setFeedback(`${fr ? 'Serveur inaccessible' : 'Server unreachable'} (${err instanceof Error ? err.message : 'network'}).`);
    }
  };

  const handleRequestTransfer = async () => {
    if (isOffline) {
      setFeedback(
        fr
          ? 'Hors-ligne : soumettez les demandes de transfert dès retour du réseau (aucune fausse réservation locale).'
          : 'Offline: transfer requests require online connectivity to prevent double-booking.'
      );
      return;
    }
    try {
      await requestTransferMobile(sourceLoc, destLoc, query.trim(), Math.max(1, Number(qty) || 1), reason);
      setFeedback(fr ? `Demande de transfert soumise (${sourceLoc} → ${destLoc}, ${qty} u. ${query}).` : `Transfer request submitted (${sourceLoc} → ${destLoc}, ${qty} units ${query}).`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur serveur');
    }
  };

  const handleManagerApprove = async () => {
    if (isOffline) {
      setFeedback(
        fr
          ? 'Bloqué hors-ligne : aucune approbation manager ni réservation atomique n’est autorisée hors-ligne.'
          : 'Blocked offline: manager transfer approvals and stock reservations are never permitted offline.'
      );
      return;
    }
    try {
      await approveTransferMobile(approveId.trim(), 1, Math.max(1, Number(qty) || 1));
      setFeedback(fr ? `Transfert ${approveId} approuvé et réservé atomiquement.` : `Transfer ${approveId} approved and atomically reserved.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Refusé (RBAC / SoD)');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Recherche Pièce OEM & Demande Transfert' : 'OEM Part Lookup & Transfer Request'}
        </Text>
        <Text style={styles.label}>{fr ? 'SKU / OEM / Code-barres / Véhicule' : 'SKU / OEM / Barcode / Vehicle'}</Text>
        <TextInput value={query} onChangeText={setQuery} style={styles.input} />
        <MobileBarcodeScanner
          fr={fr}
          labelFr="Scanner code-barres / QR pièce"
          labelEn="Scan Part Barcode / QR"
          onScanned={(data) => {
            setQuery(data);
            setFeedback(`${fr ? 'Code scanné' : 'Scanned'}: ${data}`);
          }}
          onDenied={() => setFeedback(fr ? 'Caméra refusée — saisie manuelle SKU active.' : 'Camera denied — manual SKU input active.')}
        />
        <Pressable accessibilityRole="button" onPress={() => void handleSearch()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>{fr ? 'Rechercher au serveur' : 'Search Live Catalog'}</Text>
        </Pressable>

        <View style={styles.row3}>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Source' : 'Source'}</Text>
            <TextInput value={sourceLoc} onChangeText={setSourceLoc} style={styles.input} />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Dest.' : 'Dest.'}</Text>
            <TextInput value={destLoc} onChangeText={setDestLoc} style={styles.input} />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Qté' : 'Qty'}</Text>
            <TextInput value={qty} onChangeText={setQty} keyboardType="numeric" style={styles.input} />
          </View>
        </View>

        <Text style={styles.label}>{fr ? 'Motif' : 'Reason'}</Text>
        <TextInput value={reason} onChangeText={setReason} style={styles.input} />
        <Pressable accessibilityRole="button" onPress={() => void handleRequestTransfer()} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>{fr ? 'Soumettre demande de transfert' : 'Submit Transfer Request'}</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Approbation Manager Indépendante (En ligne)' : 'Independent Manager Approval (Online Only)'}
        </Text>
        <Text style={styles.label}>{fr ? 'Référence transfert' : 'Transfer Reference'}</Text>
        <TextInput value={approveId} onChangeText={setApproveId} style={styles.input} />
        <Pressable accessibilityRole="button" onPress={() => void handleManagerApprove()} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {fr ? 'Approuver & Réserver (Manager ≠ Demandeur)' : 'Approve & Reserve (Maker ≠ Checker)'}
          </Text>
        </Pressable>
      </View>

      {feedback && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{feedback}</Text>
        </View>
      )}
    </ScrollView>
  );
};

export const WarehouseDispatchMobileScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const fr = locale === 'fr-CM';
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [transferId, setTransferId] = useState('TRF-2026-0001');
  const [skuCode, setSkuCode] = useState('OA-0001');
  const [dispatchedQty, setDispatchedQty] = useState('4');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleOpenCamera = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setFeedback(fr ? 'Caméra refusée — saisie manuelle SKU active.' : 'Camera denied — manual SKU input active.');
        return;
      }
    }
    setScannerOpen((prev) => !prev);
  };

  const handleDispatch = async () => {
    const qty = Math.max(1, Number(dispatchedQty) || 0);
    if (isOffline) {
      setFeedback(
        fr
          ? 'Hors-ligne : Les approbations et expéditions inter-sites nécessitent une validation serveur en ligne.'
          : 'Offline: Inter-site approvals and dispatches require online server authority.'
      );
      return;
    }
    try {
      await dispatchTransferMobile(transferId.trim(), 1, qty);
      setFeedback(fr ? `Transfert ${transferId} expédié (${qty} u. ${skuCode}) vers le transit.` : `Transfer ${transferId} dispatched (${qty} units ${skuCode}) into transit.`);
    } catch (err) {
      setFeedback(
        fr
          ? `Refusé / hors connexion serveur (${err instanceof Error ? err.message : 'réseau'}). Aucune fausse confirmation enregistrée.`
          : `Server rejected or unreachable (${err instanceof Error ? err.message : 'network'}). No false confirmation recorded.`
      );
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Préparation & Expédition Entrepôt (WH1)' : 'Warehouse Pick & Dispatch (WH1)'}
        </Text>
        <Text style={styles.muted}>
          {fr
            ? 'Scanner un emplacement ou une référence SKU avant remise au transport interne.'
            : 'Scan a bin or SKU barcode before handing stock into internal transit.'}
        </Text>

        <Pressable accessibilityRole="button" onPress={() => void handleOpenCamera()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            {scannerOpen
              ? fr ? 'Fermer Caméra Code-barres' : 'Close Barcode Camera'
              : fr ? 'Scanner SKU / Bon de transfert' : 'Scan SKU / Transfer Barcode'}
          </Text>
        </Pressable>

        {scannerOpen && permission?.granted && (
          <View style={styles.cameraFrame}>
            <CameraView
              style={styles.camera}
              barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'ean13'] }}
              onBarcodeScanned={({ data }) => {
                if (data.startsWith('TRF-')) {
                  setTransferId(data);
                } else {
                  setSkuCode(data);
                }
                setScannerOpen(false);
                setFeedback(`${fr ? 'Code scanné' : 'Scanned'}: ${data}`);
              }}
            />
          </View>
        )}

        <Text style={styles.label}>{fr ? 'N° Bon de transfert approuvé' : 'Approved Transfer Ref'}</Text>
        <TextInput value={transferId} onChangeText={setTransferId} style={styles.input} />

        <Text style={styles.label}>SKU / Code-barres</Text>
        <TextInput value={skuCode} onChangeText={setSkuCode} style={styles.input} />

        <Text style={styles.label}>{fr ? 'Quantité préparée & expédiée' : 'Picked & Dispatched Qty'}</Text>
        <TextInput value={dispatchedQty} onChangeText={setDispatchedQty} keyboardType="numeric" style={styles.input} />

        <Pressable accessibilityRole="button" onPress={() => void handleDispatch()} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {fr ? 'Confirmer l’expédition (Transit)' : 'Confirm Dispatch (In-Transit)'}
          </Text>
        </Pressable>
      </View>

      {feedback && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{feedback}</Text>
        </View>
      )}
    </ScrollView>
  );
};

export const ShopReceiptMobileScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const fr = locale === 'fr-CM';
  const [transferId, setTransferId] = useState('TRF-2026-0001');
  const [goodQty, setGoodQty] = useState('3');
  const [damagedQty, setDamagedQty] = useState('1');
  const [missingQty, setMissingQty] = useState('0');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleConfirmReceipt = async () => {
    const g = Math.max(0, Number(goodQty) || 0);
    const d = Math.max(0, Number(damagedQty) || 0);
    const m = Math.max(0, Number(missingQty) || 0);

    if ((d > 0 || m > 0) && note.trim().length < 4) {
      setFeedback(
        fr
          ? 'Un motif d’écart détaillé est obligatoire lorsque des pièces sont avariées ou manquantes (mise en quarantaine).'
          : 'A discrepancy note is required whenever damaged or missing units are reported (quarantine routing).'
      );
      return;
    }

    if (isOffline) {
      setFeedback(
        fr
          ? 'Hors-ligne : La réception officielle et la création d’écart en quarantaine nécessitent le serveur.'
          : 'Offline: Official transfer receipt and quarantine discrepancy posting require server connectivity.'
      );
      return;
    }

    try {
      await confirmReceiptMobile(transferId.trim(), 2, g, d, m, note.trim());
      setFeedback(
        fr
          ? `Réception confirmée pour ${transferId} : ${g} bon(s), ${d} avarié(s), ${m} manquant(s).`
          : `Receipt confirmed for ${transferId}: ${g} good, ${d} damaged, ${m} missing.`
      );
    } catch (err) {
      setFeedback(
        fr
          ? `Échec réception serveur (${err instanceof Error ? err.message : 'SoD / Réseau'}). L’expéditeur ne peut jamais réceptionner son propre transfert.`
          : `Receipt rejected (${err instanceof Error ? err.message : 'SoD / Network'}). Dispatcher can never self-receive.`
      );
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Réception Boutique & Contrôle Écarts (SH1)' : 'Shop Receipt & Discrepancy Check (SH1)'}
        </Text>
        <Text style={styles.muted}>
          {fr
            ? 'Règle de conservation : Bon + Avarié + Manquant = Quantité expédiée. Tout écart part en quarantaine.'
            : 'Conservation rule: Good + Damaged + Missing = Dispatched. Any variance routes to quarantine.'}
        </Text>

        <Text style={styles.label}>{fr ? 'Référence transfert en transit' : 'In-Transit Transfer Ref'}</Text>
        <TextInput value={transferId} onChangeText={setTransferId} style={styles.input} />
        <MobileBarcodeScanner
          fr={fr}
          labelFr="Scanner bon de livraison / colis"
          labelEn="Scan Delivery / Transfer QR"
          onScanned={(data) => {
            setTransferId(data);
            setFeedback(`${fr ? 'Transfert scanné' : 'Scanned transfer'}: ${data}`);
          }}
          onDenied={() => setFeedback(fr ? 'Caméra refusée — saisie manuelle active.' : 'Camera denied — manual entry active.')}
        />

        <View style={styles.row3}>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Bon état' : 'Good'}</Text>
            <TextInput value={goodQty} onChangeText={setGoodQty} keyboardType="numeric" style={styles.input} />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Avarié' : 'Damaged'}</Text>
            <TextInput value={damagedQty} onChangeText={setDamagedQty} keyboardType="numeric" style={styles.input} />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Manquant' : 'Missing'}</Text>
            <TextInput value={missingQty} onChangeText={setMissingQty} keyboardType="numeric" style={styles.input} />
          </View>
        </View>

        <Text style={styles.label}>{fr ? 'Constat d’écart / quarantaine' : 'Discrepancy / Quarantine Note'}</Text>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder={fr ? 'Ex: Cartouche fissurée à l’arrivée...' : 'e.g. Cracked housing on arrival...'}
          style={styles.input}
        />

        <Pressable accessibilityRole="button" onPress={() => void handleConfirmReceipt()} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {fr ? 'Valider la réception indépendante' : 'Confirm Independent Receipt'}
          </Text>
        </Pressable>
      </View>

      {feedback && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{feedback}</Text>
        </View>
      )}
    </ScrollView>
  );
};

export const BlindCountAndOfflineSyncScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const fr = locale === 'fr-CM';
  const [locationCode, setLocationCode] = useState('SH1');
  const [sku, setSku] = useState('OA-0002');
  const [countedQty, setCountedQty] = useState('8');
  const [queue, setQueue] = useState<QueuedOfflineAutoOp[]>([]);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void loadOfflineQueue().then(setQueue);
    void getLastSyncTimestamp().then(setLastSync);
  }, []);

  const handleSaveBlindCount = async () => {
    const qty = Math.max(0, Number(countedQty) || 0);
    const updated = await enqueueOfflineOp('BLIND_STOCK_COUNT', sku.trim(), locationCode.trim(), {
      sku: sku.trim(),
      countedQty: qty,
      systemQtyHidden: true,
      storageEngine: 'EXPO_SECURE_STORE',
    });
    setQueue(updated);
    setFeedback(
      fr
        ? `Comptage aveugle enregistré dans la file chiffrée (${sku} = ${qty} u. à ${locationCode}). En attente d’approbation indépendante après synchronisation.`
        : `Blind count saved in encrypted queue (${sku} = ${qty} units at ${locationCode}). Requires independent manager approval after sync.`
    );
  };

  const handleSyncNow = async () => {
    if (isOffline) {
      setFeedback(fr ? 'Impossible de synchroniser en mode hors-ligne.' : 'Cannot sync while Offline Mode is enabled.');
      return;
    }
    const res = await syncOfflineQueueToServer(DEVICE_ID);
    const updated = await loadOfflineQueue();
    setQueue(updated);
    setLastSync(res.lastSyncIso);
    setFeedback(
      fr
        ? `Synchronisé: ${res.synced} · Conflits quarantaine: ${res.conflicts} · En attente: ${res.remaining}${res.error ? ` (${res.error})` : ''}`
        : `Synced: ${res.synced} · Quarantined conflicts: ${res.conflicts} · Remaining: ${res.remaining}${res.error ? ` (${res.error})` : ''}`
    );
  };

  const handleConflictAction = async (opId: string, action: 'RETRY' | 'MARK_REVIEWED') => {
    const updated = await resolveQuarantinedConflict(opId, action);
    setQueue(updated);
  };

  const conflicts = queue.filter((q) => q.syncState === 'CONFLICT_QUARANTINED');

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Inventaire physique aveugle & File chiffrée' : 'Blind Stock Count & Encrypted Sync Queue'}
        </Text>
        <Text style={styles.muted}>
          {fr
            ? `Dernière sync : ${lastSync ? lastSync.slice(0, 19).replace('T', ' ') + ' UTC' : 'Jamais'} · Stockage chiffré actif.`
            : `Last sync: ${lastSync ? lastSync.slice(0, 19).replace('T', ' ') + ' UTC' : 'Never'} · Encrypted local queue active.`}
        </Text>

        <Text style={styles.label}>{fr ? 'Site / Boutique' : 'Location'}</Text>
        <TextInput value={locationCode} onChangeText={setLocationCode} style={styles.input} />

        <Text style={styles.label}>SKU</Text>
        <TextInput value={sku} onChangeText={setSku} style={styles.input} />
        <MobileBarcodeScanner
          fr={fr}
          labelFr="Scanner SKU pour comptage"
          labelEn="Scan SKU for Blind Count"
          onScanned={(data) => {
            setSku(data);
            setFeedback(`${fr ? 'SKU scanné' : 'Scanned SKU'}: ${data}`);
          }}
          onDenied={() => setFeedback(fr ? 'Caméra refusée — saisie manuelle active.' : 'Camera denied — manual entry active.')}
        />

        <Text style={styles.label}>{fr ? 'Quantité physique comptée' : 'Physical Counted Qty'}</Text>
        <TextInput value={countedQty} onChangeText={setCountedQty} keyboardType="numeric" style={styles.input} />

        <Pressable accessibilityRole="button" onPress={() => void handleSaveBlindCount()} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {fr ? 'Enregistrer comptage aveugle (File locale)' : 'Record Blind Count (Encrypted Queue)'}
          </Text>
        </Pressable>

        <Pressable accessibilityRole="button" onPress={() => void handleSyncNow()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            {fr ? `Synchroniser la file (${queue.length})` : `Sync Encrypted Queue (${queue.length})`}
          </Text>
        </Pressable>
      </View>

      {conflicts.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>
            {fr ? `Conflits en quarantaine (${conflicts.length})` : `Quarantined Sync Conflicts (${conflicts.length})`}
          </Text>
          {conflicts.map((c) => (
            <View key={c.id} style={styles.conflictRow}>
              <Text style={styles.conflictTitle}>{c.kind} · {c.referenceCode}</Text>
              <Text style={styles.muted}>{c.conflictReason || 'Conflit serveur'}</Text>
              <View style={styles.row3}>
                <Pressable onPress={() => void handleConflictAction(c.id, 'RETRY')} style={[styles.secondaryBtn, { flex: 1 }]}>
                  <Text style={styles.secondaryBtnText}>{fr ? 'Réessayer' : 'Retry'}</Text>
                </Pressable>
                <Pressable onPress={() => void handleConflictAction(c.id, 'MARK_REVIEWED')} style={[styles.secondaryBtn, { flex: 1 }]}>
                  <Text style={[styles.secondaryBtnText, { color: TOKENS.dangerText }]}>{fr ? 'Escalader' : 'Escalate'}</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      )}

      {feedback && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{feedback}</Text>
        </View>
      )}
    </ScrollView>
  );
};

export const PosAndReleaseMobileScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const fr = locale === 'fr-CM';
  const [grantCode, setGrantCode] = useState('GRT-SH1-001');
  const [grantExpiresAtIso, setGrantExpiresAtIso] = useState(() => new Date(Date.now() + 8 * 3600 * 1000).toISOString());
  const [sku, setSku] = useState('OA-0001');
  const [qty, setQty] = useState('1');
  const [saleId, setSaleId] = useState('SALE-2026-0001');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleOfflineGrantSale = async () => {
    if (!grantCode.trim()) {
      setFeedback(fr ? 'Une allocation hors-ligne signée et exclusive est obligatoire.' : 'A signed exclusive offline stock grant is required.');
      return;
    }
    if (Date.parse(grantExpiresAtIso) <= Date.now()) {
      setFeedback(
        fr
          ? 'Allocation hors-ligne expirée : vente locale bloquée (max 8h). Renouvelez en ligne.'
          : 'Offline stock grant expired: counter sale blocked. Renew grant online.'
      );
      return;
    }
    await enqueueOfflineOp(
      'OFFLINE_SALE',
      sku.trim(),
      'SH1',
      { sku: sku.trim(), qty: Math.max(1, Number(qty) || 1), paymentMethod: 'CASH', localReceiptPendingSync: true },
      grantCode.trim()
    );
    setFeedback(
      fr
        ? `Vente comptoir locale enregistrée sous allocation signée ${grantCode}. Confirmation centrale après synchronisation serveur.`
        : `Local counter sale queued under signed grant ${grantCode}. Central confirmation requires server acceptance.`
    );
  };

  const handleApproveRelease = async () => {
    if (isOffline) {
      setFeedback(
        fr
          ? 'Bloqué hors-ligne : la validation manager de sortie de vente exige le serveur en ligne.'
          : 'Blocked offline: manager sale stock release approval requires online server.'
      );
      return;
    }
    try {
      await approveSaleReleaseMobile(saleId.trim(), 1);
      setFeedback(fr ? `Sortie stock vente ${saleId} approuvée par manager.` : `Sale stock release ${saleId} approved by manager.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Refusé');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Comptoir POS (Allocation Hors-Ligne Exclusive)' : 'Counter POS (Signed Offline Grant)'}
        </Text>
        <Text style={styles.label}>{fr ? 'Code allocation signée (max 8h)' : 'Signed Grant Code (Max 8h)'}</Text>
        <TextInput value={grantCode} onChangeText={setGrantCode} style={styles.input} />
        <Text style={styles.label}>{fr ? 'Expiration allocation (ISO UTC)' : 'Grant Expiry (ISO UTC)'}</Text>
        <TextInput value={grantExpiresAtIso} onChangeText={setGrantExpiresAtIso} style={styles.input} />
        <MobileBarcodeScanner
          fr={fr}
          labelFr="Scanner code-barres pièce (POS)"
          labelEn="Scan Part Barcode (POS)"
          onScanned={(data) => {
            setSku(data);
            setFeedback(`${fr ? 'Article scanné' : 'Scanned SKU'}: ${data}`);
          }}
          onDenied={() => setFeedback(fr ? 'Caméra refusée — saisie manuelle active.' : 'Camera denied — manual entry active.')}
        />
        <View style={styles.row3}>
          <View style={styles.col}>
            <Text style={styles.label}>SKU</Text>
            <TextInput value={sku} onChangeText={setSku} style={styles.input} />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Quantité' : 'Qty'}</Text>
            <TextInput value={qty} onChangeText={setQty} keyboardType="numeric" style={styles.input} />
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => void handleOfflineGrantSale()} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {fr ? 'Enregistrer vente sous allocation signée' : 'Record Sale Under Signed Grant'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Approbation Sortie Stock Vente (Pilote Strict)' : 'Approve Sale Stock Release (Strict Pilot)'}
        </Text>
        <Text style={styles.label}>{fr ? 'N° Facture / Commande' : 'Sale Order ID'}</Text>
        <TextInput value={saleId} onChangeText={setSaleId} style={styles.input} />
        <Pressable accessibilityRole="button" onPress={() => void handleApproveRelease()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            {fr ? 'Approuver sortie (Manager ≠ Caissier)' : 'Approve Release (Manager ≠ Cashier)'}
          </Text>
        </Pressable>
      </View>

      {feedback && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{feedback}</Text>
        </View>
      )}
    </ScrollView>
  );
};

export const EmployeeAndOwnerMobileScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const fr = locale === 'fr-CM';
  const [startDate, setStartDate] = useState('2026-08-10');
  const [endDate, setEndDate] = useState('2026-08-15');
  const [leaveReason, setLeaveReason] = useState('Congés annuels planifiés');
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleClockIn = async () => {
    await enqueueOfflineOp('ATTENDANCE_CLOCK', 'CLOCK-IN', 'SH1', {
      clockInUtc: new Date().toISOString(),
      deviceId: DEVICE_ID,
    });
    setFeedback(
      fr
        ? 'Pointage enregistré localement (horodatage UTC) et mis en file pour synchronisation RH.'
        : 'Attendance clock-in recorded (UTC timestamp) and queued for HR sync.'
    );
  };

  const handleSubmitLeave = async () => {
    if (isOffline) {
      setFeedback(fr ? 'Connectez-vous au serveur pour soumettre une demande de congé.' : 'Connect online to submit a leave request.');
      return;
    }
    try {
      await submitLeaveRequestMobile('ANNUAL', startDate, endDate, leaveReason);
      setFeedback(fr ? 'Demande de congé soumise au service RH.' : 'Leave request submitted to HR.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur serveur');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Portail Employé : Pointage & Congés' : 'Employee Portal: Attendance & Leave'}
        </Text>
        <Pressable accessibilityRole="button" onPress={() => void handleClockIn()} style={styles.primaryBtn}>
          <Text style={styles.primaryBtnText}>
            {fr ? 'Enregistrer mon pointage arrivée' : 'Clock In Now'}
          </Text>
        </Pressable>

        <View style={styles.row3}>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Début' : 'Start'}</Text>
            <TextInput value={startDate} onChangeText={setStartDate} style={styles.input} />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>{fr ? 'Fin' : 'End'}</Text>
            <TextInput value={endDate} onChangeText={setEndDate} style={styles.input} />
          </View>
        </View>
        <Text style={styles.label}>{fr ? 'Motif congé' : 'Leave Reason'}</Text>
        <TextInput value={leaveReason} onChangeText={setLeaveReason} style={styles.input} />
        <Pressable accessibilityRole="button" onPress={() => void handleSubmitLeave()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            {fr ? 'Soumettre demande de congé' : 'Submit Leave Request'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {fr ? 'Pilotage Propriétaire & Verrous' : 'Owner Monitoring & Gates'}
        </Text>
        <Text style={styles.muted}>
          {isOffline
            ? fr
              ? 'Hors-ligne : les indicateurs consolidés multi-agences ne sont pas actualisés.'
              : 'Offline: consolidated multi-branch KPIs are stale until reconnected.'
            : fr
              ? 'Connecté à l’API Spring Boot OPES AUTO · 3 Agences · 5 Entrepôts · 3 Boutiques · Verrou Paie CNPS (HTTP 428) actif.'
              : 'Connected to OPES AUTO Spring Boot API · 3 Branches · 5 Warehouses · 3 Shops · CNPS Payroll Gate (HTTP 428) enforced.'}
        </Text>
      </View>

      {feedback && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{feedback}</Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { padding: TOKENS.pagePaddingDp, gap: 16 },
  card: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 8,
    padding: 16,
    gap: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: TOKENS.ink },
  label: { fontSize: 13, fontWeight: '600', color: TOKENS.muted },
  muted: { fontSize: 14, color: TOKENS.muted },
  row3: { flexDirection: 'row', gap: 8 },
  col: { flex: 1, gap: 4 },
  cameraFrame: { height: 190, borderRadius: 8, overflow: 'hidden', borderWidth: 1, borderColor: TOKENS.line },
  camera: { flex: 1 },
  conflictRow: {
    borderTopWidth: 1,
    borderTopColor: TOKENS.line,
    paddingTop: 10,
    gap: 6,
  },
  conflictTitle: { fontSize: 14, fontWeight: '700', color: TOKENS.dangerText },
  input: {
    minHeight: TOKENS.minTouchDp,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 6,
    paddingHorizontal: 12,
    fontSize: TOKENS.bodyFontSize,
    color: TOKENS.ink,
    backgroundColor: TOKENS.surface,
  },
  primaryBtn: {
    minHeight: TOKENS.minTouchDp,
    backgroundColor: TOKENS.primary,
    borderRadius: 6,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  primaryBtnText: { color: TOKENS.primaryText, fontSize: 15, fontWeight: '700' },
  secondaryBtn: {
    minHeight: TOKENS.minTouchDp,
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 6,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  secondaryBtnText: { color: TOKENS.ink, fontSize: 15, fontWeight: '600' },
  warningBanner: {
    backgroundColor: TOKENS.warningBg,
    borderWidth: 1,
    borderColor: '#E8CF96',
    borderRadius: 8,
    padding: 12,
  },
  warningText: { fontSize: 14, fontWeight: '600', color: TOKENS.warningText },
});
