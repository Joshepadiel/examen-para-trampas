import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Body, Card, colors, Muted, Screen, Title } from '@/components/ui';
import { isConfigured } from '@/lib/config';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {isConfigured ? (
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.card },
            headerTintColor: colors.text,
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: colors.bg },
            headerBackButtonDisplayMode: 'minimal',
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="alumno/index" options={{ title: 'Entrar a un examen' }} />
          {/* Durante el examen no hay barra ni gesto para regresar. */}
          <Stack.Screen name="alumno/examen" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="alumno/listo" options={{ headerShown: false, gestureEnabled: false }} />
          <Stack.Screen name="maestro/index" options={{ title: 'Maestro' }} />
          <Stack.Screen name="maestro/nuevo" options={{ title: 'Nuevo examen' }} />
          <Stack.Screen name="maestro/editar/[id]" options={{ title: 'Editar examen' }} />
          <Stack.Screen name="maestro/examen/[id]" options={{ title: 'Examen' }} />
          <Stack.Screen name="maestro/intento/[id]" options={{ title: 'Alumno' }} />
        </Stack>
      ) : (
        <SetupNeeded />
      )}
    </SafeAreaProvider>
  );
}

function SetupNeeded() {
  return (
    <Screen edgesTop>
      <Title>Falta un paso</Title>
      <Card>
        <Body>
          La app todavía no está conectada a su base de datos. Abre el archivo{' '}
          <Body style={{ fontWeight: '700' }}>app/src/lib/config.ts</Body> y pega ahí la URL y la clave
          pública de tu proyecto de Supabase.
        </Body>
        <Muted>Las instrucciones paso a paso están en el archivo GUIA.md del proyecto.</Muted>
      </Card>
    </Screen>
  );
}
