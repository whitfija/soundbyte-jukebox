# soundbyte-jukebox - demo at https://soundbyte-jukebox.web.app/

 a music library web application.

## features

- browse the ranked library in grid or list view
- search by title, artist or year, and sort by ranking, album, artist or year
- view album details, or jump to a random album
- add and edit albums (login required)
- 1v1 battles to rank albums, with adjustable difficulty and the option to keep an album in play (login required)
- battle grid: drag 9 to 200 albums into order and save (login required)
- pick specific albums from the search or sort page and battle them in the grid
- drag and drop to reorder the whole library on the sort page (login required)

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