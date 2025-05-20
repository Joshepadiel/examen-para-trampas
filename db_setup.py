import pyodbc

def crear_tablas():
    # Conexión a SQL Server
    conn = pyodbc.connect(
        'DRIVER={ODBC Driver 17 for SQL Server};'
        'SERVER=DESKTOP-6BLHEG7\\SQLEXPRESS;'
        'DATABASE=ExamenDB;'
        'Trusted_Connection=yes;'
    )
    cursor = conn.cursor()

    # Crear tabla respuestas si no existe
    cursor.execute('''
    IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'respuestas')
    BEGIN
        CREATE TABLE respuestas (
            id INT IDENTITY(1,1) PRIMARY KEY,
            alumno NVARCHAR(255),
            pregunta_id NVARCHAR(50),
            respuesta NVARCHAR(MAX),
            tiempo NVARCHAR(50),
            sospechoso INT
        )
    END
    ''')

    # Crear tabla eventos si no existe
    cursor.execute('''
    IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'eventos')
    BEGIN
        CREATE TABLE eventos (
            id INT IDENTITY(1,1) PRIMARY KEY,
            alumno NVARCHAR(255),
            evento NVARCHAR(MAX),
            timestamp NVARCHAR(100)
        )
    END
    ''')

    conn.commit()
    conn.close()
    print("Tablas creadas/verificadas correctamente en SQL Server")

if __name__ == "__main__":
    crear_tablas()
