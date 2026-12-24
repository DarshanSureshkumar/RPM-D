import React, { useState } from 'react';
import { SafeAreaView, StatusBar, StyleSheet } from 'react-native';
import { ExpertiseAuth, ExpertSession } from './src/screens/ExpertiseAuth';
import { ExpertiseAppShell } from './src/screens/ExpertiseAppShell';
import { RpmSplashScreen } from './src/components/RpmSplashScreen';
import { logoutExpertJwt } from './src/services/apiClient';
import { COLORS } from './src/theme';

export default function App() {
  const [session, setSession] = useState<ExpertSession | null>(null);
  const [showSplash, setShowSplash] = useState(true);

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar barStyle={showSplash ? 'light-content' : 'dark-content'} />
      {session ? (
        <ExpertiseAppShell
          session={session}
          onLogout={() => {
            void logoutExpertJwt();
            setSession(null);
          }}
        />
      ) : (
        <ExpertiseAuth onLogin={(s) => setSession(s)} />
      )}
      {showSplash && <RpmSplashScreen onFinish={() => setShowSplash(false)} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.white },
});
