/** Tipos de evento que la app registra durante el examen (deben coincidir con log_event en la base de datos). */
export type ProctorEventKind =
  | 'salio_app'
  | 'regreso'
  | 'perdio_foco'
  | 'captura_pantalla'
  | 'grabacion_pantalla'
  | 'pantalla_dividida'
  | 'pegado'
  | 'intento_salir'
  | 'sin_conexion';

const LABELS: Record<string, string> = {
  salio_app: 'Salió de la app',
  regreso: 'Volvió al examen',
  perdio_foco: 'Abrió notificaciones o una ventana encima del examen',
  captura_pantalla: 'Tomó una captura de pantalla',
  grabacion_pantalla: 'Grabó la pantalla',
  pantalla_dividida: 'Usó pantalla dividida o ventana flotante',
  pegado: 'Pegó texto en una respuesta',
  intento_salir: 'Intentó salir con el botón "atrás"',
  sin_conexion: 'Se quedó sin internet',
  reingreso: 'Cerró la app y volvió a entrar',
};

export function eventLabel(kind: string): string {
  return LABELS[kind] ?? kind;
}

/** Eventos que solo informan (no suman sospecha). */
export function isInformational(kind: string): boolean {
  return kind === 'regreso';
}
