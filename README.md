# soundbyte-jukebox - demo at https://soundbyte-jukebox.web.app/

 a retro-inspired music library web application.

## testing

required files:
- `jukebox/src/package.json` (app + functions deps)
- `jukebox/src/functions/config/serviceAccountKey.json` (admin credentials)

local firebase serving:

```powershell
cd jukebox/src
firebase login
$env:GOOGLE_APPLICATION_CREDENTIALS = "functions/config/serviceAccountKey.json"
firebase emulators:start --only functions --project soundbyte-jukebox
```

battle endpoints (emulator prefix, full path in browser/curl):

```
http://127.0.0.1:5001/soundbyte-jukebox/us-central1/app/battle?keep=<albumID>&window=250&password=<yourpassword>
http://127.0.0.1:5001/soundbyte-jukebox/us-central1/app/battle/pair?keep=<albumID>&window=250&password=<yourpassword>
http://127.0.0.1:5001/soundbyte-jukebox/us-central1/app/battle/grid?count=9&window=250&password=<yourpassword>
```

relative links break under the emulator prefix (known firebase functions emulator quirk); links work normally on firebase hosting.
