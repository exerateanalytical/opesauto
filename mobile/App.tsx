import React, { useState } from 'react';
import { SafeAreaView, View, Text, Pressable, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { TOKENS, MobileLocale } from './src/theme/tokens';
import { CustomerMobileScreen, StaffFieldMobileScreen } from './src/screens/MobileWorkspaces';
import { clearMobileSession, getMobileAccessToken, signInMobileOidcPkce } from './src/api/client';

export default function App() {
  const [surface, setSurface] = useState<'CUSTOMER' | 'STAFF_FIELD'>('CUSTOMER');
  const [locale, setLocale] = useState<MobileLocale>('fr-CM');
  const [isOffline, setIsOffline] = useState(false);
  const [oidcNotice, setOidcNotice] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<boolean>(() => Boolean(getMobileAccessToken()));

  const handleOidcPress = async () => {
    if (signedIn) {
      clearMobileSession();
      setSignedIn(false);
      setOidcNotice('Signed out mobile OIDC session.');
      return;
    }
    const res = await signInMobileOidcPkce();
    setSignedIn(res.ok);
    setOidcNotice(res.detail);
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.header}>
        <Text style={styles.brand}>CamTransport Mobile</Text>
        <View style={styles.headerActions}>
          <Pressable onPress={() => void handleOidcPress()} style={styles.actionBtn}>
            <Text style={styles.actionBtnText}>{signedIn ? 'Sign Out' : 'OIDC'}</Text>
          </Pressable>
          <Pressable
            onPress={() => setLocale(locale === 'fr-CM' ? 'en-CM' : 'fr-CM')}
            style={styles.actionBtn}
          >
            <Text style={styles.actionBtnText}>{locale === 'fr-CM' ? 'FR' : 'EN'}</Text>
          </Pressable>
          <Pressable onPress={() => setIsOffline(!isOffline)} style={styles.actionBtn}>
            <Text style={styles.actionBtnText}>{isOffline ? 'Offline' : 'Online'}</Text>
          </Pressable>
        </View>
      </View>

      {oidcNotice && (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{oidcNotice}</Text>
        </View>
      )}

      <View style={styles.tabs}>
        <Pressable
          onPress={() => setSurface('CUSTOMER')}
          style={[styles.tab, surface === 'CUSTOMER' && styles.tabActive]}
        >
          <Text style={[styles.tabText, surface === 'CUSTOMER' && styles.tabTextActive]}>
            Customer PWA/Native
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSurface('STAFF_FIELD')}
          style={[styles.tab, surface === 'STAFF_FIELD' && styles.tabActive]}
        >
          <Text style={[styles.tabText, surface === 'STAFF_FIELD' && styles.tabTextActive]}>
            Staff Field App
          </Text>
        </Pressable>
      </View>

      <View style={{ flex: 1 }}>
        {surface === 'CUSTOMER' ? (
          <CustomerMobileScreen locale={locale} isOffline={isOffline} />
        ) : (
          <StaffFieldMobileScreen locale={locale} isOffline={isOffline} />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: TOKENS.bg },
  header: {
    height: 60,
    backgroundColor: TOKENS.surface,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: { fontSize: 18, fontWeight: '700', color: TOKENS.ink },
  headerActions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: TOKENS.line,
    borderRadius: 6,
    justifyContent: 'center',
  },
  actionBtnText: { fontSize: 12, fontWeight: '700', color: TOKENS.ink },
  noticeBar: {
    backgroundColor: TOKENS.warningBg,
    borderBottomWidth: 1,
    borderBottomColor: '#E8CF96',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  noticeText: { fontSize: 12, fontWeight: '600', color: TOKENS.warningText },
  tabs: {
    flexDirection: 'row',
    backgroundColor: TOKENS.surface,
    borderBottomWidth: 1,
    borderBottomColor: TOKENS.line,
  },
  tab: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: TOKENS.primary },
  tabText: { fontSize: 13, fontWeight: '600', color: TOKENS.muted },
  tabTextActive: { color: TOKENS.primary, fontWeight: '700' },
});
