# Less data from the database (egress), Camp half

**Why.** Supabase bills what leaves the database. Camp read the whole people table (2.8 MB on the wire) for every list and the 370 KB site map with every settings read: about 4 GB in a quiet month and 60 to 100 GB in a camp week. The two apps together must fit 5 GB a month. Approved 17 Dec 2026 ("server changes"; no phone storage). Measurements: `C:\dev\egress-2026-12\REPORT.md`.

## Design
1. **Change check, in 64 buckets** (`src/repositories/supabase/table-cache.ts`, `cachedRows`) for people and the two history tables. One small query says whether anything changed; if so, only the changed buckets are downloaded, about 1/64 of the table for one check-in. Any writer changes the fingerprint, so a list is as fresh as before.
2. **Settings without the map.** `getSingleton()` no longer reads `site_map_image`. `getSiteMapImage()` downloads it once per version, checked by md5.
3. **No type list per connection** (`pg-arrays.ts`, `fetch_types: false`): about 8 KB saved on each new connection.

## Rules
- Lists only. Check-in, sign-out and every locked read go straight to the database as before. No new refusal anywhere on the check-in path.
- A church or zone list goes straight to the database until this instance holds the table (`isHeld`), so a cold start does not download everyone for one church.
- A failed check is an error like any failed read. There is no silent old copy.
- Encrypted columns stay encrypted in memory. Nothing is stored on phones, on disk or in a shared cache.
- No migration and no change under `public/`.

**Known limit.** If one transaction changes people in two buckets between the check and the download, one list read can show half of it; the next read is right. Lists already had gaps of this kind between their statements.
