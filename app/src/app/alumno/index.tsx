import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Body, Button, ErrorBox, Field, InfoBox, Screen } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { examSession } from '@/lib/exam-session';
import { ensureStudentSession, supabase } from '@/lib/supabase';
import type { JoinResult } from '@/lib/types';

export default function StudentJoin() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanCode = code.trim().toUpperCase();
  const canJoin = cleanCode.length === 6 && name.trim().length >= 2;

  async function join() {
    setError(null);
    setLoading(true);
    try {
      await ensureStudentSession();
      const { data, error: rpcError } = await supabase.rpc('join_exam', {
        p_code: cleanCode,
        p_name: name.trim(),
      });
      if (rpcError) throw rpcError;
      const err = (data as { error?: string } | null)?.error;
      if (err) throw new Error(err);
      examSession.set(data as JoinResult);
      router.replace('/alumno/examen');
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Field
        label="Código del examen"
        placeholder="Ej. X7K2PQ"
        value={code}
        onChangeText={(t) => setCode(t.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6))}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        style={{ fontSize: 26, letterSpacing: 6, fontWeight: '700', textAlign: 'center' }}
      />
      <Field
        label="Tu nombre completo"
        placeholder="Nombre y apellido"
        value={name}
        onChangeText={setName}
        autoCapitalize="words"
        autoComplete="name"
        maxLength={80}
        returnKeyType="go"
        onSubmitEditing={() => canJoin && join()}
      />

      <InfoBox tone="warn">
        <View style={{ gap: 6 }}>
          <Body style={{ fontWeight: '700' }}>Antes de empezar</Body>
          <Body>Mientras haces el examen, tu maestro podrá ver si:</Body>
          <Body>• sales de la app o abres otra,</Body>
          <Body>• tomas capturas de pantalla,</Body>
          <Body>• usas pantalla dividida o ventanas flotantes,</Body>
          <Body>• pegas texto copiado,</Body>
          <Body>• cierras la app y vuelves a entrar.</Body>
          <Body>En Android se ocultan las ventanas flotantes, se borra el portapapeles y la app te pedirá “fijar” la pantalla: acepta para empezar.</Body>
          <Body>No se graba tu cámara, tu micrófono ni tu pantalla.</Body>
        </View>
      </InfoBox>

      <ErrorBox message={error} />
      <Button title="Empezar examen" onPress={join} loading={loading} disabled={!canJoin} />
    </Screen>
  );
}
