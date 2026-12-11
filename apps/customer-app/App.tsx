import React, { useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import { AuthOnboarding, CustomerSession } from './src/screens/AuthOnboarding';
import { CustomerAppShell } from './src/screens/CustomerAppShell';
import { RpmSplashScreen } from './src/components/RpmSplashScreen';
import { COLORS } from './src/theme';

export default function App() {
  const [session, setSession] = useState<CustomerSession | null>(null);
  const [showSplash, setShowSplash] = useState(true);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle={showSplash ? 'light-content' : 'dark-content'} />
      {session ? (
        <CustomerAppShell
          session={session}
          onUpdateSession={(patch) => setSession((prev) => (prev ? { ...prev, ...patch } : prev))}
          onLogout={() => setSession(null)}
        />
      ) : (
        <AuthOnboarding onAuthenticated={(s) => setSession(s)} />
      )}
      {showSplash && <RpmSplashScreen onFinish={() => setShowSplash(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.white,
  },
});
