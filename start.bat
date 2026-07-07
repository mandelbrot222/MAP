@echo off
echo ============================================
echo   Narrows Marina Interactive Map
echo ============================================
echo.
echo Starting local web server...
echo Open your browser to: http://localhost:8080
echo Press Ctrl+C to stop the server.
echo.
python -m http.server 8080
pause
