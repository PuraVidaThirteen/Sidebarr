import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';

import { AppText } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { isOAuthCallbackUrl, registerOAuthPrompt, type OAuthPromptResult } from '@/services/auth/oauth-prompt';

export function OAuthWebViewHost() {
  const theme = useTheme();
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const resolver = useRef<((result: OAuthPromptResult) => void) | null>(null);
  const settled = useRef(false);

  useEffect(() => {
    registerOAuthPrompt(
      (url) =>
        new Promise<OAuthPromptResult>((resolve) => {
          settled.current = false;
          resolver.current = resolve;
          setAuthUrl(url);
        }),
    );
    return () => registerOAuthPrompt(null);
  }, []);

  const finish = (result: OAuthPromptResult) => {
    if (settled.current) return;
    settled.current = true;
    resolver.current?.(result);
    resolver.current = null;
    setAuthUrl(null);
  };

  const onNav = (nav: WebViewNavigation) => {
    if (isOAuthCallbackUrl(nav.url)) {
      finish({ type: 'success', url: nav.url });
      return false;
    }
    return true;
  };

  return (
    <Modal
      visible={!!authUrl}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => finish({ type: 'cancel' })}>
      <SafeAreaView style={[styles.root, { backgroundColor: theme.background }]}>
        <View style={styles.header}>
          <Pressable onPress={() => finish({ type: 'cancel' })} hitSlop={12} accessibilityLabel="Cancel sign-in">
            <Ionicons name="close" size={26} color={theme.text} />
          </Pressable>
          <AppText variant="headline">Sign in</AppText>
          <View style={styles.spacer} />
        </View>
        {authUrl ? (
          <WebView
            source={{ uri: authUrl }}
            originWhitelist={['*']}
            onShouldStartLoadWithRequest={onNav}
            onNavigationStateChange={(nav) => {
              if (isOAuthCallbackUrl(nav.url)) finish({ type: 'success', url: nav.url });
            }}
            startInLoadingState
            incognito
            setSupportMultipleWindows={false}
          />
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
  },
  spacer: { width: 26 },
});
