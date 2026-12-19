# Local Installation & Restart Guide (Windows / VS Code)

## 1. Initial Setup (One-Time)
1. **Backend Virtual Environment:**
   ```powershell
   cd "d:\Calibo\Web Developing\attendance-tracking\backend"
   python -m venv .venv
   .\.venv\Scripts\pip.exe install -r requirements.txt
   ```
2. **Frontend Dependencies:**
   ```powershell
   cd "d:\Calibo\Web Developing\attendance-tracking\frontend"
   npm install
   ```
3. **Configure Environment:** Edit `backend\.env` and enter your MySQL credentials (`DB_HOST=localhost`, `DB_PORT=3306`, `DB_USER=root`, `DB_PASSWORD="..."`, `DB_NAME="Attendance Tracking"`).
4. **Create Database, Migrate & Seed:**
   ```powershell
   cd "d:\Calibo\Web Developing\attendance-tracking\backend"
   .\.venv\Scripts\python.exe .\scripts\init_db.py
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\python.exe .\scripts\seed_dev.py
   ```

## 2. Starting / Restarting the Application Later
From the project root (`d:\Calibo\Web Developing\attendance-tracking`):
1. Ensure Windows service `MySQL80` is running (`Start-Service MySQL80` if stopped).
2. Run:
   ```powershell
   .\start-project.ps1
   ```
   Or start independently:
   - Backend: `.\start-backend.ps1`
   - Frontend: `.\start-frontend.ps1`
3. Open **http://localhost:5173** in your browser.
4. To stop, close the two PowerShell server windows (or press `Ctrl+C` in each). Existing MySQL data persists safely across restarts without re-seeding or recreating tables.
