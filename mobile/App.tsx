import React, { useState } from 'react';
import { SafeAreaView, View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { TOKENS, MobileLocale } from './src/theme/tokens';
import {
  BlindCountAndOfflineSyncScreen,
  EmployeeAndOwnerMobileScreen,
  PosAndReleaseMobileScreen,
  ShopReceiptMobileScreen,
  StockSearchAndTransferMobileScreen,
  WarehouseDispatchMobileScreen,
} from './src/screens/MobileWorkspaces';
import { clearMobileSession, getMobileAccessToken, signInMobileOidcPkce } from './src/api/client';

type MobileTab = 'SEARCH' | 'DISPATCH' | 'RECEIPT' | 'STOCKTAKE' | 'POS' | 'ESS_OWNER';

export default function App() {
  const [tab, setTab] = useState<MobileTab>('SEARCH');
  const [locale, setLocale] = useState<MobileLocale>('fr-CM');
  const [isOffline, setIsOffline] = useState(false);
  const [oidcNotice, setOidcNotice] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<boolean>(() => Boolean(getMobileAccessToken()));

  const fr = locale === 'fr-CM';

  const handleOidcPress = async () => {
    if (signedIn) {
      clearMobileSession();
      setSignedIn(false);
      setOidcNotice(fr ? 'Session mobile OIDC fermée.' : 'Mobile OIDC session signed out.');
      return;
    }
    const res = await signInMobileOidcPkce();
    setSignedIn(res.ok);
    setOidcNotice(res.detail);
  };

  const tabs: Array<{ id: MobileTab; fr: string; en: string }> = [
    { id: 'SEARCH', fr: 'Stock & Transfert', en: 'Stock & Transfer' },
    { id: 'DISPATCH', fr: 'Expédition', en: 'Dispatch' },
    { id: 'RECEIPT', fr: 'Réception', en: 'Receipt' },
    { id: 'STOCKTAKE', fr: 'Inventaire', en: 'Stocktake' },
    { id: 'POS', fr: 'Vente / Sortie', en: 'POS / Release' },
    { id: 'ESS_OWNER', fr: 'RH & Pilotage', en: 'HR & Owner' },
  ];

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.brand}>OPES AUTO Mobile</Text>
        <View style={styles.headerActions}>
          <Pressable onPress={() => void handleOidcPress()} style={styles.actionBtn}>
            <Text style={styles.actionBtnText}>{signedIn ? 'SSO ✓' : 'OIDC'}</Text>
          </Pressable>
          <Pressable
            onPress={() => setLocale(locale === 'fr-CM' ? 'en-CM' : 'fr-CM')}
            style={styles.actionBtn}
          >
            <Text style={styles.actionBtnText}>{locale === 'fr-CM' ? 'FR' : 'EN'}</Text>
          </Pressable>
          <Pressable onPress={() => setIsOffline(!isOffline)} style={styles.actionBtn}>
            <Text style={styles.actionBtnText}>{isOffline ? 'Off' : 'On'}</Text>
          </Pressable>
        </View>
      </View>

      {isOffline && (
        <View style={styles.offlineBar}>
          <Text style={styles.offlineText}>
            {fr
              ? 'MODE HORS-LIGNE — Stock réseau non temps réel · Approbations & ajustements bloqués'
              : 'OFFLINE MODE — Network stock stale · Approvals & adjustments blocked'}
          </Text>
        </View>
      )}

      {oidcNotice && (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{oidcNotice}</Text>
        </View>
      )}

      <View style={styles.tabsWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
          {tabs.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[styles.tab, tab === item.id && styles.tabActive]}
            >
              <Text style={[styles.tabText, tab === item.id && styles.tabTextActive]}>
                {fr ? item.fr : item.en}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <View style={{ flex: 1 }}>
        {tab === 'SEARCH' && <StockSearchAndTransferMobileScreen locale={locale} isOffline={isOffline} />}
        {tab === 'DISPATCH' && <WarehouseDispatchMobileScreen locale={locale} isOffline={isOffline} />}
        {tab === 'RECEIPT' && <ShopReceiptMobileScreen locale={locale} isOffline={isOffline} />}
        {tab === 'STOCKTAKE' && <BlindCountAndOfflineSyncScreen locale={locale} isOffline={isOffline} />}
        {tab === 'POS' && <PosAndReleaseMobileScreen locale={locale} isOffline={isOffline} />}
        {tab === 'ESS_OWNER' && <EmployeeAndOwnerMobileScreen locale={locale} isOffline={isOffline} />}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: TOKENS.bg },
  header: {
    height: TOKENS.headerHeightDp,
    backgroundColor: TOKENS.navy,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  headerActions: { flexDirection: 'row', gap: 6 },
  actionBtn: {
    minHeight: 40,
    minWidth: 44,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#2D4863',
    borderRadius: 6,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1E364D',
  },
  actionBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  offlineBar: {
    backgroundColor: TOKENS.dangerBg,
    borderBottomWidth: 1,
    borderBottomColor: '#E8B8B8',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  offlineText: { fontSize: 12, fontWeight: '700', color: TOKENS.dangerText },
  noticeBar: {
    backgroundColor: TOKENS.warningBg,
    borderBottomWidth: 1,
    borderBottomColor: '#E8CF96',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  noticeText: { fontSize: 12, fontWeight: '600', color: TOKENS.warningText },
  tabsWrapper: {
    backgroundColor: TOKENS.surface,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  tabs: {
    flexDirection: 'row',
    paddingHorizontal: 8,
  },
  tab: {
    minHeight: TOKENS.minTouchDp,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: TOKENS.primary },
  tabText: { fontSize: 14, fontWeight: '600', color: TOKENS.muted },
  tabTextActive: { color: TOKENS.primary, fontWeight: '700' },
});
