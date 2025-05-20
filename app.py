from flask import Flask, render_template, request, redirect, url_for, jsonify
import random
import datetime
import pyodbc

app = Flask(__name__)

# Preguntas del examen
preguntas = [
    {"id": 1, "texto": "¿Qué es una variable?"},
    {"id": 2, "texto": "¿Qué es un bucle for?"},
    {"id": 3, "texto": "¿Para qué sirve un condicional if?"},
    {"id": 4, "texto": "¿Qué es una función en programación?"},
    {"id": 5, "texto": "¿Qué significa print en Python?"}
]

def conectar_sqlserver():
    conn = pyodbc.connect(
        'DRIVER={ODBC Driver 17 for SQL Server};'
        'SERVER=DESKTOP-6BLHEG7\\SQLEXPRESS;'
        'DATABASE=ExamenDB;'
        'Trusted_Connection=yes;'
    )
    return conn

def guardar_sql(alumno, respuestas, tiempo, sospechoso):
    conn = conectar_sqlserver()
    cursor = conn.cursor()
    for pregunta_id, respuesta in respuestas.items():
        # Extraer solo el número de la pregunta_id (quitar el 'q')
        numero_pregunta = pregunta_id.replace('q', '')
        cursor.execute('''
            INSERT INTO respuestas (alumno, pregunta_id, respuesta, tiempo, sospechoso)
            VALUES (?, ?, ?, ?, ?)
        ''', (alumno, numero_pregunta, respuesta, tiempo, int(sospechoso)))
    conn.commit()
    conn.close()

@app.route('/')
def inicio():
    return redirect(url_for('examen', alumno_id="anonimo"))

@app.route('/examen/<alumno_id>')
def examen(alumno_id):
    preguntas_aleatorias = random.sample(preguntas, len(preguntas))
    return render_template('examen.html', preguntas=preguntas_aleatorias, alumno=alumno_id)

@app.route('/submit', methods=['POST'])
def submit():
    alumno = request.form['alumno']
    tiempo = request.form['tiempo']
    respuestas = {k: v for k, v in request.form.items() if k.startswith('q')}

    sospechoso = 0
    if int(tiempo) < 10 or all(r.strip() == '' for r in respuestas.values()):
        sospechoso = 1

    guardar_sql(alumno, respuestas, tiempo, sospechoso)
    return f"<h3>Gracias, {alumno}. Respuestas guardadas.</h3><pre>{respuestas}</pre><p>Tiempo: {tiempo}s</p>"

@app.route('/evento', methods=['POST'])
def registrar_evento():
    try:
        data = request.get_json()
        if not data or 'alumno' not in data or 'evento' not in data:
            return jsonify({"status": "error", "message": "Datos incompletos"}), 400
        
        alumno = data.get('alumno', 'anonimo')
        evento = data.get('evento')
        timestamp = data.get('timestamp', datetime.datetime.now().isoformat())

        print(f"[EVENTO] {timestamp}: {alumno} - {evento}")

        conn = conectar_sqlserver()
        cursor = conn.cursor()
        cursor.execute('''
            INSERT INTO eventos (alumno, evento, timestamp)
            VALUES (?, ?, ?)
        ''', (alumno, evento, timestamp))
        conn.commit()
        conn.close()

        return jsonify({"status": "ok", "message": "Evento registrado"}), 200
    except Exception as e:
        print(f"Error al registrar evento: {str(e)}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/mensajes_chatbot/<tipo>', methods=['GET'])
def mensajes_chatbot(tipo):
    mensajes = {
        'bienvenida': "Bienvenido al examen. Responde con honestidad y tómate tu tiempo.",
        'tiempo': "Recuerda revisar tus respuestas antes de enviar.",
        'salida': "Has abandonado la página del examen. Esto quedará registrado.",
        'regreso': "Has vuelto al examen. Continúa donde lo dejaste."
    }
    mensaje = mensajes.get(tipo, "Continúa con tu examen.")
    return jsonify({"mensaje": mensaje})

@app.route("/monitor")
def monitor():
    conn = conectar_sqlserver()
    cursor = conn.cursor()
    # Obtener respuestas agrupadas por alumno
    cursor.execute("SELECT alumno, pregunta_id, respuesta, tiempo, sospechoso FROM respuestas ORDER BY alumno, pregunta_id")
    rows = cursor.fetchall()
    
    # Organizar respuestas por alumno en un diccionario
    respuestas_por_alumno = {}
    for row in rows:
        alumno = row[0]
        if alumno not in respuestas_por_alumno:
            respuestas_por_alumno[alumno] = []
        respuestas_por_alumno[alumno].append({
            "pregunta": row[1],
            "respuesta": row[2],
            "tiempo": row[3],
            "sospechoso": row[4]
        })
    
    # Obtener eventos recientes
    cursor.execute("SELECT TOP 50 alumno, evento, timestamp FROM eventos ORDER BY id DESC")
    eventos = [{"alumno": row[0], "evento": row[1], "timestamp": row[2]} for row in cursor.fetchall()]
    
    conn.close()
    return render_template("monitor.html", respuestas_por_alumno=respuestas_por_alumno, eventos=eventos)

@app.route("/datos-eventos")
def datos_eventos():
    conn = pyodbc.connect(
        'DRIVER={ODBC Driver 17 for SQL Server};'
        'SERVER=DESKTOP-6BLHEG7\\SQLEXPRESS;'
        'DATABASE=ExamenDB;'
        'Trusted_Connection=yes;'
    )
    cursor = conn.cursor()
    cursor.execute("SELECT alumno, evento, timestamp FROM eventos ORDER BY id DESC")
    eventos = [{"alumno": row[0], "evento": row[1], "timestamp": row[2]} for row in cursor.fetchall()]
    conn.close()
    return jsonify(eventos)

@app.route("/limpiar_datos", methods=["POST"])
def limpiar_datos():
    try:
        conn = conectar_sqlserver()
        cursor = conn.cursor()
        cursor.execute("DELETE FROM respuestas")
        cursor.execute("DELETE FROM eventos")
        conn.commit()
        conn.close()
        return jsonify({"status": "ok", "message": "Datos eliminados correctamente"})
    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)