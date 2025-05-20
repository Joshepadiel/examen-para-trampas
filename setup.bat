@echo off
echo Configurando entorno para la aplicación de examen con SQL Server...

:: Instalar dependencias de Python
echo Instalando las dependencias necesarias...
python -m pip install flask pyodbc

:: Verificar que se instalaron correctamente
echo Verificando la instalación...
python -c "import flask, pyodbc; print('Flask version:', flask.__version__); print('pyodbc version:', pyodbc.version)"

:: Crear/verificar tablas en SQL Server
echo Creando tablas en SQL Server...
python db_setup.py

echo.
echo Configuración completa! Ahora puedes ejecutar la aplicación con:
echo   python app.py

pause
