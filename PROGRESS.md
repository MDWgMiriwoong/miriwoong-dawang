# Development progress

This file tracks the staged implementation of the Miriwoong Language Atlas.

## Stage 0 — Inspect and plan

- [x] Inspect geographical datasets
- [x] Verify geometry types and coordinate systems
- [x] Identify actual attribute names
- [x] Verify OBJECTID uniqueness
- [x] Identify potentially sensitive attributes
- [x] Determine geographical extent and appropriate initial zoom
- [x] Create PROJECT_SPEC.md, PROGRESS.md and README.md
- [x] Establish the project structure

**Status:** complete

### Dataset findings

| File | Geometry | Features | CRS | Size (sanitised) |
|---|---|---|---|---|
| places | Point | 79 | WGS 84 | ~18 KB |
| rivers | LineString / MultiLineString | 1464 | WGS 84 after export | ~1.3 MB |
| waterbodies | MultiPolygon | 1 (Lake Argyle) | WGS 84 after export from GDB | ~299 KB |

Place extent: longitude 128.101 to 130.010, latitude -17.322 to -15.207.

Issues discovered:

1. `data/waterbodies.geojson` as supplied was identical to `rivers.geojson` (line features). The real waterbody layer in the local geodatabase is Lake Argyle.
2. Place `PopupInfo` contains original KML HTML, including cultural notes. Deployment copies omit PopupInfo and other KML fields.
3. Several `EnglishName` / `ExtraInfo` values contain dreaming associations, restricted cultural references, personal names and internal mapping notes. These require human review before public release.
4. Duplicate place names exist: Dengawiyem, Marralam, Yirralalem. Marralam OBJECTIDs 41 and 42 share identical coordinates.
5. OBJECTID 79 is missing from the place export. Existing OBJECTIDs remain unique.

## Stage 1 — Static geographical map

- [x] Initialise Leaflet
- [x] Load geographical layers
- [x] Style rivers, waterbodies and points
- [x] Implement place and river labels
- [x] Implement zoom-dependent visibility
- [x] Implement layer toggles
- [x] Implement place search
- [x] Implement initial extent and reset controls

**Status:** complete

Verified in the browser: overview map, Lake Argyle, rivers, place markers, search, layer toggles, reset extent, and labels at closer zoom.

## Stage 2 — Place selection and document interface

- [x] Implement point selection
- [x] Implement collapsible place sidebar
- [x] Display approved place attributes
- [x] Implement document cards
- [x] Implement empty states
- [x] Implement enlarged image viewing
- [x] Implement responsive layout

**Status:** complete for the local prototype

Verified: Mirima panel and documents, Jilbirri empty state, enlarged photograph viewer, desktop sidebar, and mobile bottom sheet.

Place attributes still require human approval before public release.

## Stage 3 — Automatic image processing

- [x] Implement browser-based image decoding
- [x] Implement automatic resizing
- [x] Implement WebP encoding and JPEG fallback
- [x] Implement iterative compression
- [x] Implement image size validation
- [x] Implement metadata removal
- [x] Implement processed-image preview
- [x] Implement memory cleanup

**Status:** complete

Browser checks passed for a small image, a large landscape image, a portrait image, PNG input, SVG rejection, and a corrupted file. Small images were not upscaled.

## Stage 4 — Local document editing prototype

- [x] IndexedDB document service
- [x] Create, edit and delete documents
- [x] Store compressed image blobs
- [x] Author and date fields
- [x] Document validation
- [x] Persistence across browser reloads
- [x] Identify local prototype mode

**Status:** complete

Verified: text-only document creation, editing, confirmed deletion, and persistence after reload. The interface labels local prototype mode clearly.

## Stage 5 — Firebase project setup

- [x] Provide Firebase Console instructions
- [x] Prepare Security Rules and index configuration
- [x] Wait for the user to supply Firebase web configuration

**Status:** Firebase project `thing1-44803` is connected. Security Rules, the composite index, and an editor account are in place.

Instructions are in `README.md`.

## Stage 6 — Firestore persistence and authentication

- [x] Firestore document service
- [x] Firebase Authentication
- [x] Authorised editor list
- [x] Security Rules
- [x] Real-time document retrieval
- [x] Native Firestore Bytes storage
- [ ] Emulator testing
- [x] Live testing against a configured Firebase project

**Status:** Live Firebase reads and an editor save have been confirmed. Emulator tests still have not been run on this machine.

Emulator tests were attempted and did not run. This machine has Java 8; current Firebase tools need a newer JDK. Unauthenticated, unauthorised and authorised editor behaviour still needs to be tested after Firebase is configured.

## Stage 7 — Optimisation and classroom testing

- [x] Presentation mode
- [x] Classroom and mobile checks
- [x] Pagination support in the Firestore service
- [x] Data export including images
- [ ] Live quota and network-failure checks against Firestore

**Status:** local classroom checks complete. Shared Firestore behaviour still depends on Stage 5.

Verified locally: presentation mode hides editing controls, mobile layout, export download, and image-processing limits.

## Stage 8 — GitHub Pages deployment

- [x] Production build with relative asset paths
- [x] GitHub Pages workflow prepared
- [ ] Public-release approval for geographical data
- [ ] Actual GitHub Pages deployment
- [ ] Live Firebase authorised-domain configuration

**Status:** not deployed. The site is not publicly accessible.

`npm run build` succeeds. The workflow refuses to deploy until `PUBLIC_RELEASE_APPROVED` exists.

## Stage 9 — Documentation and handover

- [x] Complete README.md
- [x] Teacher-facing user guide

**Status:** documentation prepared for local operation and Firebase handover. Live Firebase and GitHub Pages steps remain to be carried out by the project owner.

## Later addition — static place audio

- [x] Static recordings stored with the website
- [x] Player shown only for places listed in `public/audio/places.json`
- [x] No visitor or teacher upload controls
- [ ] Maintainer to add approved recording files

**Status:** place-name recordings added from the dictionary audio folders, including the spelling variants and shared-name places approved after review. Doon Doon / Doondoong was left unmatched.

## Later addition — satellite basemap

- [x] Optional satellite imagery background
- [x] Street map and satellite kept mutually exclusive
- [x] Attribution shown on the map

**Status:** optional EOxCloudless 2025 satellite basemap added. The atlas still works without an external background.

## Later addition — closer zoom and higher-resolution satellite

- [x] Map zoom increased so a town or building can fill the screen
- [x] Satellite layer changed to higher-resolution imagery

**Status:** closer classroom zoom added. Verified in the browser: Dawoon/Kununurra satellite buildings at close zoom, maximum zoom 19, and street map at the same scale.

## Later addition — display settings

- [x] Settings dialog for text size and background opacity
- [x] Choices persist in the current browser

**Status:** visitors can change text size and map background opacity from Settings.

## Later addition — teacher-edited English names

- [x] Authorised teachers can change the English name shown for a place
- [x] Changes stored in Firestore, original GeoJSON left unchanged
- [x] Search uses the current English name
- [ ] Republish Firestore Security Rules so English-name saves are allowed

**Status:** editor control added. Live saves need the updated `firestore.rules` published in the Console.

## Later addition — place tags

- [x] Authorised teachers can add tags such as community, station, gilijing or jiyilng
- [x] Visitors can filter the map by tag
- [x] Search includes tags and respects the active filter
- [ ] Republish Firestore Security Rules so tag saves are allowed

**Status:** tag editing and filtering added. Live saves need the updated `firestore.rules` published in the Console.

## Later addition — direction language arrows

- [x] Compass arrows for north, south, east and west
- [x] Upstream and downstream arrows on the Ord River
- [x] Teachers can save the Miriwoong words for those arrows
- [x] English labels remain visible beside the language words
- [ ] Republish Firestore Security Rules so direction-word saves are allowed

**Status:** classroom direction overlay added. Live saves need the updated `firestore.rules` published in the Console.

## Later addition — direction sentence game

- [x] Game that picks a main place and a reference place
- [x] Students drag north, south, east or west into the sentence
- [x] Question pattern: Gama MAIN REFERENCE-banjelng?
- [x] Answer pattern: MAIN DIRECTION REFERENCE-banjelng
- [x] Reference places ending in ng assimilate to m before -banjelng

**Status:** classroom direction game added. Saved Miriwoong direction words are used when they are available.

## Later addition — Ord River upstream/downstream game

- [x] Game that picks Ord River places, including teacher-added places
- [x] Places within 3 km of the Ord River
- [x] Places at least 5 km apart
- [x] Question pattern: Gama MAIN REFERENCE-banjelng?
- [x] Answer pattern: MAIN DIRECTION REFERENCE-banjelng with upstream or downstream

**Status:** classroom river-direction game added. Saved upstream and downstream words are used when they are available.

## Later addition — teacher-added places

- [x] Authorised teachers can add a place by entering the name, notes and coordinates
- [x] Teacher-added places appear on the map, in search and in games
- [x] Teachers can edit or delete a place they added
- [x] Original GeoJSON files stay unchanged
- [ ] Republish Firestore Security Rules so teacher-added places can be saved

**Status:** add-place controls added. Live saves need the updated `firestore.rules` published in the Console.
