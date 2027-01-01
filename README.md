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
firebase serve
```

battle endpoints (emulator prefix, full path in browser/curl):

```
http://127.0.0.1:5001/soundbyte-jukebox/us-central1/app/battle?keep=<albumID>&window=250&password=<yourpassword>
http://127.0.0.1:5001/soundbyte-jukebox/us-central1/app/battle/pair?keep=<albumID>&window=250&password=<yourpassword>
http://127.0.0.1:5001/soundbyte-jukebox/us-central1/app/battle/grid?count=9&window=250&password=<yourpassword>
http://127.0.0.1:5001/soundbyte-jukebox/us-central1/app/battle/grid?ids=42,13,7&window=250&password=<yourpassword>
```

relative links break under the emulator prefix (known firebase functions emulator quirk); links work normally on firebase hosting.

battle features:
- details page: "Battle" button starts a 1v1 battle with that album kept (`?keep=<albumID>`)
- sort page: click 3+ album cards to select them, then click "Battle Selected" to open them in the battle grid
- grid battle: click winner first, then loser — winner takes the loser's rank and the rest bump down
