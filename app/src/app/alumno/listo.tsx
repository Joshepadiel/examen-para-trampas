import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { Body, Button, Card, colors, InfoBox, Muted, Screen, Title } from '@/components/ui';
import { examSession } from '@/lib/exam-session';

export default function StudentDone() {
  const [result] = useState(() => examSession.getResult());

  const hasMultiple = !!result && result.max_score !== null && Number(result.max_score) > 0;

  return (
    <Screen edgesTop>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 40 }}>
        <Text style={{ fontSize: 64 }}>✅</Text>
        <Title style={{ textAlign: 'center' }}>Examen entregado</Title>
        {result ? <Muted style={{ textAlign: 'center' }}>{result.title}</Muted> : null}
      </View>

      {result && hasMultiple ? (
        <Card style={{ alignItems: 'center' }}>
          <Muted>{result.pending_open ? 'Calificación por ahora' : 'Tu calificación'}</Muted>
          <Text style={{ fontSize: 44, fontWeight: '900', color: colors.primary }}>
            {formatNum(result.score)} / {formatNum(result.max_score)}
          </Text>
          <Muted>puntos</Muted>
        </Card>
      ) : null}

      {result?.pending_open ? (
        <InfoBox>Tu maestro revisará las respuestas abiertas y la calificación puede subir.</InfoBox>
      ) : null}

      <Body style={{ textAlign: 'center' }}>Ya puedes cerrar la app.</Body>
      <Button title="Volver al inicio" variant="secondary" onPress={() => router.replace('/')} />
    </Screen>
  );
}

function formatNum(n: number | null): string {
  if (n === null || n === undefined) return '0';
  const v = Number(n);
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}
