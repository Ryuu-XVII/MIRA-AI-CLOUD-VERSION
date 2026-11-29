# Luna AI Cloud Platform

An intelligent voice-enabled artificial intelligence interface powered by Gemini 3.5 Flash, ElevenLabs text-to-speech, and Firebase.

## Setup and Installation

1. Install dependencies:
```bash
npm install
```

2. Run development server:
```bash
npm run dev
```

3. Build for production:
```bash
npm run build
```

## 3D desktop companion

Run `npm run companion:dev` and open [Luna Core](http://127.0.0.1:5174). Use the
**Luna 3D model** switch to open the browser preview, then **Load VRM** to select a
self-contained `.vrm` file. The imported model and idle animations run without a
cloud connection. The [model inspector](http://127.0.0.1:5174/?view=companion)
includes manual motion controls and 4K PNG export.

On Windows, install the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/#windows),
then run `npm run tauri -- dev` for the desktop app or `npm run tauri -- build` for
the NSIS installer. Chat and record in Luna Core, and use the **Luna desktop overlay**
switch to move her between the Companion sandbox and your desktop. The tray menu adjusts her size, resets her position,
and reopens Luna Core. Press **Ctrl+Shift+F10** to switch the overlay between click-through
mode and its controls for dragging or loading a model. On this PC,
Luna loads automatically from `%LOCALAPPDATA%\com.adnaan.mira\avatars\Luna_Amagi_Free.vrm`.
An imported model overrides that default until you select **Reset model**.

### Local chat, voice, and memory

On Windows, put `GEMINI_API_KEY` and `ELEVENLABS_API_KEY` in the local `.env` and
run `npm run companion:local` before opening LUNA Core. The API listens at
`127.0.0.1:5175`. Optional values are `LUNA_GEMINI_MODEL` and
`LUNA_ELEVENLABS_VOICE_ID`.

Set `INWORLD_API_KEY` to the Base64 API key from the Inworld Portal and restart the
local service to enable Inworld. Luna uses Asuka by default when Inworld is configured.
Use **Settings → Voice provider** to switch between Inworld and your existing ElevenLabs
voice. `LUNA_INWORLD_VOICE_ID` optionally overrides Asuka.

The desktop app connects automatically. The local server uses the existing
Firebase CLI session to find the matching Luna memory profile. It reads recent
history from Firestore and saves completed exchanges to the existing
`users/{uid}` history and `messages` collection.
