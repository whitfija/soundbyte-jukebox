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
