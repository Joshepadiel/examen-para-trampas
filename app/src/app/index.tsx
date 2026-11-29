import { router } from 'expo-router';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, Muted, Screen } from '@/components/ui';
import { APP_NAME, PRIVACY_URL } from '@/lib/config';

export default function Home() {
  return (
    <Screen edgesTop>
      <View style={styles.hero}>
        <Image source={require('@/assets/images/logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
        <Text style={styles.appName}>{APP_NAME}</Text>
        <Muted style={{ textAlign: 'center' }}>Exámenes en el celular, vigilados en tiempo real.</Muted>
      </View>

      <RoleCard
        emoji="🎒"
        title="Soy alumno"
        text="Entra con el código que te dio tu maestro."
        onPress={() => router.push('/alumno')}
      />
      <RoleCard
        emoji="🧑‍🏫"
        title="Soy maestro"
        text="Crea exámenes y ve quién hace trampa mientras contestan."
        onPress={() => router.push('/maestro')}
      />

      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(PRIVACY_URL)} style={{ paddingVertical: 16 }}>
        <Text style={styles.link}>Política de privacidad</Text>
      </Pressable>
    </Screen>
  );
}

function RoleCard({ emoji, title, text, onPress }: { emoji: string; title: string; text: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.role, pressed && { opacity: 0.85 }]}>
      <Text style={styles.roleEmoji}>{emoji}</Text>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={styles.roleTitle}>{title}</Text>
        <Muted>{text}</Muted>
      </View>
      <Text style={styles.chevron}>›</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: 10, paddingTop: 40, paddingBottom: 24 },
  logo: { width: 96, height: 96 },
  appName: { fontSize: 28, fontWeight: '800', color: colors.text, textAlign: 'center' },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 18,
  },
  roleEmoji: { fontSize: 34 },
  roleTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  chevron: { fontSize: 30, color: colors.muted },
  link: { textAlign: 'center', color: colors.primary, fontSize: 15, textDecorationLine: 'underline' },
});
