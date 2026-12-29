import React, { useState, useEffect } from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import {
  useFonts,
  Urbanist_400Regular,
  Urbanist_500Medium,
  Urbanist_600SemiBold,
  Urbanist_700Bold,
  Urbanist_800ExtraBold,
} from '@expo-google-fonts/urbanist';
import { AuthOnboarding, CustomerSession } from './src/screens/AuthOnboarding';
import { CustomerAppShell } from './src/screens/CustomerAppShell';
import { RpmSplashScreen } from './src/components/RpmSplashScreen';
import {
  restoreSecureCustomerSession,
  saveSecureCustomerSession,
  clearSecureCustomerSession,
  getCustomerJwt,
} from './src/services/apiClient';
import { COLORS } from './src/theme';

export default function App() {
  useFonts({
    Urbanist_400Regular,
    Urbanist_500Medium,
    Urbanist_600SemiBold,
    Urbanist_700Bold,
    Urbanist_800ExtraBold,
  });
  const [session, setSession] = useState<CustomerSession | null>(null);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    restoreSecureCustomerSession<CustomerSession>()
      .then((restored) => {
        if (restored) setSession(restored);
      })
      .catch(() => {});
  }, []);

  const handleAuthenticated = (s: CustomerSession) => {
    setSession(s);
    saveSecureCustomerSession(s, getCustomerJwt()).catch(() => {});
  };

  const handleLogout = () => {
    clearSecureCustomerSession().catch(() => {});
    setSession(null);
  };

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle={showSplash ? 'light-content' : 'dark-content'} />
      {session ? (
        <CustomerAppShell
          session={session}
          onUpdateSession={(patch) =>
            setSession((prev) => {
              if (!prev) return prev;
              const updated = { ...prev, ...patch };
              saveSecureCustomerSession(updated, getCustomerJwt()).catch(() => {});
              return updated;
            })
          }
          onLogout={handleLogout}
        />
      ) : (
        <AuthOnboarding onAuthenticated={handleAuthenticated} />
      )}
      {showSplash && <RpmSplashScreen onFinish={() => setShowSplash(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surfaceBg,
  },
});
