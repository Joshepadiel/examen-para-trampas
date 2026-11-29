import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, Muted, Screen } from '@/components/ui';
import { APP_NAME } from '@/lib/config';

export default function Home() {
  return (
    <Screen edgesTop>
      <View style={styles.hero}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>✓</Text>
        </View>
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
  logo: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: { color: '#fff', fontSize: 40, fontWeight: '900' },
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
});
