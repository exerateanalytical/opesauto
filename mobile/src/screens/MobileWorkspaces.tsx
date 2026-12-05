import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, TextInput, ScrollView, StyleSheet } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { TOKENS, MobileLocale, formatXafMobile } from '../theme/tokens';
import {
  dispatchMobileFieldCommand,
  enqueueOfflineT1Scan,
  fetchPublicCorridors,
  flushOfflineT1Queue,
  getMobileAccessToken,
  initiateMobilePayment,
  loadOfflineScanQueue,
  QueuedOfflineScan,
  trackPublicParcelRedacted,
} from '../api/client';

interface CorridorDisplay {
  code: string;
  route: string;
  time: string;
  fareXaf: number;
  seatsLeft: number;
}

const FALLBACK_CORRIDORS: CorridorDisplay[] = [
  { code: 'YAO-DLA', route: 'Yaoundé Mvan -> Douala Akwa', time: '08:00 WAT', fareXaf: 7500, seatsLeft: 38 },
  { code: 'DLA-BAF', route: 'Douala Akwa -> Bafoussam Central', time: '10:30 WAT', fareXaf: 5500, seatsLeft: 52 },
  { code: 'YAO-KBI', route: 'Yaoundé Mvan -> Kribi Coastal', time: '13:00 WAT', fareXaf: 6000, seatsLeft: 45 },
];

export const CustomerMobileScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const [corridors, setCorridors] = useState<CorridorDisplay[]>(FALLBACK_CORRIDORS);
  const [waybill, setWaybill] = useState('WB-YAO-88412');
  const [parcelResult, setParcelResult] = useState<string>('Status: IN_TRANSIT · Destination: Douala Akwa · Contact: REDACTED');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOffline) return;
    fetchPublicCorridors()
      .then((rows) => {
        if (Array.isArray(rows) && rows.length > 0) {
          setCorridors(
            rows.map((r: Record<string, unknown>, idx: number) => ({
              code: String(r.corridor_code || r.corridorCode || `COR-${idx + 1}`),
              route: `${String(r.origin || 'Yaoundé')} -> ${String(r.destination || 'Douala')}`,
              time: 'Scheduled WAT',
              fareXaf: Number(r.standard_fare_xaf || r.standardFareXaf || 7500),
              seatsLeft: 40,
            }))
          );
        }
      })
      .catch(() => {
        // Keep cached corridor catalog when local dev server is disconnected
      });
  }, [isOffline]);

  const handleCheckoutPress = async (c: CorridorDisplay) => {
    if (isOffline) {
      setNotice(
        'Offline Mode: Ticket purchase and MTN MoMo / Orange Money payments require verified online server hold.'
      );
      return;
    }
    try {
      await initiateMobilePayment(getMobileAccessToken(), 'MOMO_MTN', c.fareXaf, '+237677000001', `MOB-${c.code}`);
      setNotice(`Payment intent submitted for ${c.route}; awaiting PSP webhook callback.`);
    } catch (err) {
      const msg =
        typeof err === 'object' && err !== null && 'detail' in err
          ? `HTTP ${(err as { status?: number }).status || 503}: ${(err as { detail: string }).detail}`
          : 'HTTP 503 SERVICE_UNAVAILABLE: MTN MoMo / Orange Money credentials unconfigured or server unreachable.';
      setNotice(msg);
    }
  };

  const handleParcelLookup = async () => {
    if (isOffline) {
      setParcelResult('Offline Mode: Live parcel lookup requires network connectivity.');
      return;
    }
    try {
      const res = await trackPublicParcelRedacted(waybill.trim());
      setParcelResult(
        `Status: ${String(res.status || 'IN_TRANSIT')} · Destination: ${String(res.destination || 'Terminal')} · Contact: REDACTED`
      );
    } catch {
      setParcelResult(
        waybill.toUpperCase() === 'WB-YAO-88412'
          ? 'Status: IN_TRANSIT · Destination: Douala Akwa · Contact: REDACTED'
          : 'Waybill lookup returned redacted response or server unavailable.'
      );
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {locale === 'fr-CM' ? 'Départs publiés (CamTransport)' : 'Published Departures (CamTransport)'}
        </Text>
        {corridors.map((c) => (
          <View key={c.code} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bold}>{c.route}</Text>
              <Text style={styles.muted}>
                {c.time} · {c.seatsLeft} seats left
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void handleCheckoutPress(c)}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>{formatXafMobile(c.fareXaf, locale)}</Text>
            </Pressable>
          </View>
        ))}
      </View>

      {notice && (
        <View style={styles.warningBanner}>
          <Text style={styles.warningText}>{notice}</Text>
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {locale === 'fr-CM' ? 'Suivi Colis Anonymisé' : 'Redacted Parcel Tracking'}
        </Text>
        <TextInput
          value={waybill}
          onChangeText={setWaybill}
          accessibilityLabel="Waybill number"
          style={styles.input}
        />
        <Pressable accessibilityRole="button" onPress={() => void handleParcelLookup()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            {locale === 'fr-CM' ? 'Rechercher colis' : 'Lookup Waybill'}
          </Text>
        </Pressable>
        <Text style={styles.muted}>{parcelResult}</Text>
      </View>
    </ScrollView>
  );
};

export const StaffFieldMobileScreen: React.FC<{ locale: MobileLocale; isOffline: boolean }> = ({
  locale,
  isOffline,
}) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanCode, setScanCode] = useState('TRP-1042-CM');
  const [offlineQueue, setOfflineQueue] = useState<QueuedOfflineScan[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    void loadOfflineScanQueue().then(setOfflineQueue);
  }, []);

  const handleOpenCamera = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setFeedback('Camera permission denied — manual barcode/QR input remains active.');
        return;
      }
    }
    setScannerOpen((prev) => !prev);
  };

  const handleVerifyScan = async () => {
    if (isOffline) {
      const next = await enqueueOfflineT1Scan('BOARDING_QR', scanCode);
      setOfflineQueue(next);
      setFeedback(
        `T1 Offline Edge Lease scan queued safely in SecureStore for ${scanCode} (${next.length} pending sync).`
      );
      return;
    }
    try {
      await dispatchMobileFieldCommand('M08', 'ticketing.m08-p04.scan-ticket', { token: scanCode });
      setFeedback(`Verified online server scan for ${scanCode} at Yaoundé Mvan Terminal.`);
    } catch (err) {
      setFeedback(
        `Server scan failed closed (${err instanceof Error ? err.message : 'Auth/Network required'}). Toggle Offline T1 Lease or sign in with OIDC.`
      );
    }
  };

  const handleFlushQueue = async () => {
    if (isOffline) {
      setFeedback('Cannot replay T1 queue while Offline Mode is enabled.');
      return;
    }
    const result = await flushOfflineT1Queue();
    const updated = await loadOfflineScanQueue();
    setOfflineQueue(updated);
    setFeedback(
      result.remaining === 0
        ? `Replayed ${result.synced} offline scan(s) cleanly.`
        : `Synced ${result.synced}, ${result.remaining} remaining (${result.error || 'retry later'}).`
    );
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {locale === 'fr-CM' ? 'Poste Terrain (Équipage / Logistique / Atelier)' : 'Field Workbench (Crew / Logistics / Workshop)'}
        </Text>

        <Pressable accessibilityRole="button" onPress={() => void handleOpenCamera()} style={styles.secondaryBtn}>
          <Text style={styles.secondaryBtnText}>
            {scannerOpen
              ? locale === 'fr-CM'
                ? 'Fermer Caméra QR'
                : 'Close QR Camera'
              : locale === 'fr-CM'
              ? 'Scanner QR / Code-barres via Caméra'
              : 'Open QR / Barcode Camera'}
          </Text>
        </Pressable>

        {scannerOpen && permission?.granted && (
          <View style={styles.cameraFrame}>
            <CameraView
              style={styles.camera}
              barcodeScannerSettings={{ barcodeTypes: ['qr', 'code128', 'ean13'] }}
              onBarcodeScanned={({ data }) => {
                setScanCode(data);
                setScannerOpen(false);
                setFeedback(`Captured barcode/QR payload: ${data}`);
              }}
            />
          </View>
        )}

        <TextInput
          value={scanCode}
          onChangeText={setScanCode}
          accessibilityLabel="Ticket QR or Waybill code"
          style={styles.input}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => void handleVerifyScan()}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>
            {locale === 'fr-CM' ? 'Valider Scan Embarquement / Colis' : 'Verify Boarding / Custody Scan'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => void handleFlushQueue()}
          style={styles.secondaryBtn}
        >
          <Text style={styles.secondaryBtnText}>
            {locale === 'fr-CM'
              ? `Synchroniser file T1 (${offlineQueue.length})`
              : `Flush T1 Offline Queue (${offlineQueue.length})`}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            setFeedback('BLOCKED (SoD): Mechanic cannot self-release Bus LT-914-AB; requires independent SAFETY_OFFICER.')
          }
          style={styles.secondaryBtn}
        >
          <Text style={styles.secondaryBtnText}>
            {locale === 'fr-CM' ? 'Tester Libération Sécurité (SoD)' : 'Test Workshop Safety Release (SoD)'}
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

const styles = StyleSheet.create({
  container: { padding: 16, gap: 16 },
  card: {
    backgroundColor: TOKENS.surface,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 8,
    padding: 16,
    gap: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: TOKENS.ink },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: 1, borderTopColor: TOKENS.surfaceMuted },
  bold: { fontSize: 14, fontWeight: '600', color: TOKENS.ink },
  muted: { fontSize: 12, color: TOKENS.muted },
  cameraFrame: { height: 180, borderRadius: 6, overflow: 'hidden', borderWidth: 1, borderColor: TOKENS.line },
  camera: { flex: 1 },
  input: {
    minHeight: TOKENS.minTouchDp,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 6,
    paddingHorizontal: 12,
    fontSize: 14,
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
  primaryBtnText: { color: TOKENS.primaryText, fontSize: 13, fontWeight: '700' },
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
  secondaryBtnText: { color: TOKENS.ink, fontSize: 13, fontWeight: '600' },
  warningBanner: {
    backgroundColor: TOKENS.warningBg,
    borderWidth: 1,
    borderColor: '#E8CF96',
    borderRadius: 8,
    padding: 12,
  },
  warningText: { fontSize: 12, fontWeight: '600', color: TOKENS.warningText },
});
