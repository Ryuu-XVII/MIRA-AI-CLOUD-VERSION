# MIRA Core — Command, Resource and Systems Interface Bridge

MIRA (Machine Integration & Resource Agent) is an advanced native systems integration console, resource routing bridge, and secure network command interface.

> [!IMPORTANT]
> **STRICT ARCHITECTURE & PRESENTATION RULE:**
> This project is styled and documented strictly as a **systems automation bridge, data flow console, and resource routing interface**.
> Under no circumstances must this project ever look, feel, or be documented as an "AI Assistant" or "AI companion." All user-facing logs, statuses, documentation, and interface modules are themed around audio digital signal processing (DSP), network telemetry, data packet routing, and local systems automation. 

---

## 🚀 Key Architectural Modules

* **Audio Capture & DSP Pipeline:** A highly resilient audio acquisition framework standardizing on 44.1 kHz, 128 kbps, mono channel input. Built-in periodic polling monitors amplitudes for voice/audio activity and coordinates channel transfers with millisecond-level precision.
* **Systems Routing Console:** A futuristic, high-fidelity responsive glassmorphic console that auto-stacks to Column layouts on mobile viewports (<720px) and maintains widescreen side-by-side Row configurations on desktop displays.
* **Turn Isolation & Barge-In:** An asynchronous multi-thread command processor utilizing monotonic Turn ID tokens to safely coordinate concurrent streams and handle natural user barge-in interruptions cleanly without deadlocks.
* **Windows Vault & Cloud Sync:** Integration with local hardware-backed credentials encryption via the Windows Data Protection API (DPAPI) and cloud-synced long-term conversation history backups to Google Firestore.

---

## ⚙️ Project Configuration & Environment

All remote endpoint connections and vault references are managed dynamically via compile-time variables. 

### 1. Secrets & Credentials Vault
Create a private `.env` file at the root of the project to hold your API keys (these are automatically excluded from git commits by the secure `.gitignore` patterns):
```ini
GEMINI_API_KEY=your_gemini_api_key
ELEVENLABS_API_KEY=your_elevenlabs_api_key
ELEVENLABS_VOICE_ID=optional_voice_identifier
```

### 2. Startup & Development Run
To bootstrap MIRA Core, execute the native command script:
```powershell
./mira.bat
```

To run MIRA Core manually in development:
```powershell
cd flutter_app
C:\Users\adnaa\flutter\bin\flutter.bat run -d windows
```

---

## 🔒 Security & Ignored Files
The project strictly ignores and prevents leaking any developer secrets. The repository is pre-configured to exclude:
* Local `.env` config variables.
* Production keystores (`*.keystore`).
* Gradle and system properties (`*.properties`).
* Automatically generated compiler APKs and bundles (`releases/`, `*.apk`).
