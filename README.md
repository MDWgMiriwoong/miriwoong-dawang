# Miriwoong Language Atlas

Interactive geographical language-learning map for Miriwoong. Users explore named places, rivers and Lake Argyle, then open documents associated with each place.

The application is a static website. Geographical layers are GeoJSON files. Dynamic documents, including photographs, are stored in Cloud Firestore. There is no dedicated server, no Cloud Storage bucket, and no paid Firebase plan.

Until Firebase is configured, the application runs in **local prototype mode**. Documents saved in that mode stay in the current browser only.

Teacher instructions are in `TEACHER_GUIDE.md`. Full requirements are in `PROJECT_SPEC.md`. Development status is in `PROGRESS.md`.

## Current status

- Geographical datasets have been inspected and sanitised copies prepared for local development.
- The map, document interface, image processing and local IndexedDB prototype work in the browser.
- Firebase web configuration for project `thing1-44803` has been added. Google sign-in is enabled in that project.
- Firestore Security Rules and the composite index on `date` and `createdAt` are in place. Public place panels can load documents. An editor account has been authorised, and a live document save succeeded.
- Teachers can edit English names, place tags and direction words in the atlas, but the updated Security Rules for those edits still need to be published in the Console.
- Verb Builder editors can store and publish verb records after the lexicon rules in `firestore.rules` are published.
- Authorised teachers can add places by entering the name, notes and coordinates themselves. Those places are stored in Firestore and do not change the original geographical files. The updated Security Rules for adding places still need to be published.
- The map can show compass arrows and Ord River upstream/downstream arrows for classroom language teaching.
- Classroom games include a direction sentence game and an Ord River upstream/downstream game.
- Firestore Security Rules have been written, but emulator tests have **not** been run on this machine because the installed Java runtime is version 8. Current Firebase tools require a newer JDK.
- The public website has **not** been deployed.
- Public release of coordinates and place attributes still requires appropriate approval.

Do not treat this repository as a live public site until Firebase is configured, Security Rules are deployed, and geographical data is approved.

## Local development

Requirements:

- Node.js 20 or later
- A modern browser

```powershell
cd miriwoong-atlas
npm install
npm run dev
```

Open the local URL shown by Vite, usually `http://localhost:5173`.

The **Make a sentence** game loads the shared verb file from `https://mdwgmiriwoong.github.io/miriwoong-dawang/data/verbs.json`. If that published file is not available yet, the atlas falls back to `public/data/verbs.json` or a sibling Verb Builder export. After an editor publishes from the Verb Builder, the **Publish shared verbs** GitHub Action writes `public/data/verbs.json` and deploys GitHub Pages.

Validate geographical files:

```powershell
npm run validate:geo
```

Image-processing checks:

```text
http://localhost:5173/tests/image-processing.html
```

Production build:

```powershell
npm run build
npm run preview
```

The production build uses relative asset paths so it can be hosted from a GitHub Pages repository subdirectory.

## Geographical data

The application loads sanitised copies from `public/data/`. Matching copies are also stored in `data/`.

| File | Contents |
|---|---|
| `places.geojson` | 79 named points |
| `rivers.geojson` | 1464 river and waterway lines |
| `waterbodies.geojson` | Lake Argyle polygon |

Original ArcGIS exports are preserved unchanged in `data/source/` and must not be published. That folder is excluded from version control.

Place identifiers are ArcGIS `OBJECTID` values. Future exports must preserve those OBJECTID values. Firestore document IDs use the OBJECTID converted to a string.

Place labels use `Name`. The sidebar also shows `EnglishName` and `ExtraInfo` when those fields are present. Authorised teachers can change the English name and tags shown in the atlas. Those changes are stored in Firestore and do not modify the original geographical files. Visitors can filter the map by tag.

Authorised teachers can also add places. They enter the Miriwoong name, optional English name, optional notes, and coordinates themselves. A teacher-added place is stored in Firestore with an identifier that starts with `c`. The original `places.geojson` file is not changed. Teachers can later edit or delete a place they added.

The **Directions** overlay shows compass arrows and upstream/downstream arrows on the Ord River. Teachers can save the Miriwoong words for those arrows. Until a word is saved, the arrow shows the English label only. The original river files are not modified.

The **Upstream or downstream?** game uses places within 3 km of the Ord River, including teacher-added places, and keeps those places at least 5 km apart. The question is **Gama MAIN REFERENCE-banjelng?** Students drag the upstream or downstream word into **MAIN DIRECTION REFERENCE-banjelng**.

### Dataset issues found during inspection

1. The supplied `waterbodies.geojson` was identical to `rivers.geojson`. The real waterbody layer is Lake Argyle, recovered from the local geodatabase without changing the original supplied files.
2. Place `PopupInfo` contained original KML HTML, including cultural notes. Deployment copies omit PopupInfo and other KML fields.
3. Several `EnglishName` and `ExtraInfo` values contain dreaming associations, restricted cultural references, personal names and internal mapping notes. These require human review before public release.
4. Duplicate place names exist: Dengawiyem, Marralam and Yirralalem. Marralam OBJECTIDs 41 and 42 share identical coordinates.
5. OBJECTID 79 is missing from the place export. Existing OBJECTIDs remain unique.

Coordinates and attributes must not be published until the responsible people approve them. Without a file named `PUBLIC_RELEASE_APPROVED`, the GitHub Pages workflow still validates and builds the atlas but skips deployment. Create that file only after approval.

## Place audio

Some places can have static recordings. These files are added by the maintainer and stored with the website in `public/audio/`. Visitors and teachers cannot upload audio through the application.

To add a recording:

1. Copy an MP3, WAV, OGG, M4A, AAC or WebM file into `public/audio/`. MP3 is usually the smallest practical format.
2. Name the file safely, for example `46.mp3` for Mirima, whose OBJECTID is 46.
3. List the file in `public/audio/places.json`, keyed by the place OBJECTID:

```json
{
  "46": [
    { "file": "46.mp3", "label": "Place name" }
  ]
}
```

A place may have more than one recording. Use the OBJECTID, not the place name, because some names are duplicated.

4. Run `npm run validate:audio`.
5. Reload the atlas. The place panel shows a player only when a recording is listed.

Recordings deployed with the website are publicly downloadable. Add only recordings that are approved for public access. Keep an independent backup of the original audio files.

Validate the audio list:

```powershell
npm run validate:audio
```

### Maintaining geographical data

1. Keep an independent backup of the original ArcGIS exports.
2. Export WGS 84 GeoJSON from ArcGIS Pro.
3. Preserve existing `OBJECTID` values. Do not renumber places.
4. Run `python tools/prepare-geo-data.py` if you need to regenerate sanitised copies, then review the result.
5. Run `npm run validate:geo`.
6. Confirm that every place still has a unique, non-null OBJECTID.
7. Do not modify the original geographical files from the application. Teacher-added places are stored separately in Firestore.

## Local prototype mode

If `js/firebase-config.js` still contains placeholder values, the atlas uses IndexedDB in the current browser.

In this mode:

- A banner states that documents stay in this browser only.
- Editing is enabled without sign-in, so the interface can be tested.
- Sample English test documents are created for Barnanggam, Darraroo and Mirima.
- Export downloads whatever is stored in this browser.

Prototype data is not shared across devices and is not uploaded to Firebase later.

## Firebase setup

A Firebase project named `thing1` (`thing1-44803`) has been created, a web app has been registered, Firestore has been created, and Google sign-in has been enabled. The web configuration is in `js/firebase-config.js`. Security Rules still need to be published. Do not enable billing, Cloud Storage, Cloud Functions, or a paid plan.

Use a Google account that can later be transferred to the responsible language organisation.

### 1. Create a Firebase project on the Spark plan

1. Open [https://console.firebase.google.com](https://console.firebase.google.com) and sign in.
2. Click **Create a project** or **Add project**.
3. Enter a project name such as `Miriwoong Language Atlas`.
4. If you want a stable project ID, edit it now. The project ID cannot be changed later.
5. Accept the Firebase terms and continue.
6. Google Analytics is optional. This application does not need it.
7. Click **Create project**.
8. Confirm that the project is on the **Spark** plan. Spark does not require a credit card. If the Console offers an upgrade to Blaze, decline it.

### 2. Register a web app

1. On the project overview page, click the web icon `</>`.
2. Enter a nickname such as `Miriwoong Atlas Web`.
3. Do **not** tick Firebase Hosting. The public site is intended for GitHub Pages.
4. Click **Register app**.
5. Copy the `firebaseConfig` values. You will paste them into `js/firebase-config.js`.
6. Click **Continue to console**.

The web configuration is not an administrative secret. Do not download or commit a service-account key.

### 3. Create a Cloud Firestore Standard database

1. In the left panel, open **Databases & Storage > Firestore**.
2. Click **Create database**.
3. Select **Standard edition**, then **Next**.
4. Keep the database ID as `(default)`.
5. Choose an Australian location:
   - `australia-southeast1` (Sydney), or
   - `australia-southeast2` (Melbourne)
6. The location cannot be changed later.
7. Choose **production mode**, not test mode. Production mode starts closed; this project then deploys its own rules.
8. Click **Create**.
9. Do not create a Cloud Storage bucket. If the Console offers Storage, skip it.

### 4. Enable Google Authentication

1. Open **Security > Authentication**. Older Console layouts may say **Build > Authentication**.
2. Click **Get started**.
3. Open the **Sign-in method** tab.
4. Select **Google**, turn on **Enable**, choose a support email, and save.
5. Open the **Settings** tab, then **Authorized domains**.
6. Add `localhost` if it is not already listed. Projects created after 28 April 2025 do not include localhost by default.
7. After GitHub Pages is enabled, also add the Pages host, for example `YOUR_GITHUB_USERNAME.github.io`. Enter the host name only, with no `https://` and no path.

Signing in with Google does not grant editing rights. Editors must be added separately.

### 5. Put the web configuration into the application

Edit `js/firebase-config.js` and replace every placeholder:

```javascript
export const firebaseConfig = {
  apiKey: "paste-apiKey-here",
  authDomain: "paste-authDomain-here",
  projectId: "paste-projectId-here",
  storageBucket: "paste-storageBucket-here",
  messagingSenderId: "paste-messagingSenderId-here",
  appId: "paste-appId-here",
};
```

Leave `useFirebaseEmulators` set to `false` unless you are running the local emulator.

Restart `npm run dev`. The local-prototype banner should disappear, and **Teacher sign-in** should appear.

Until Security Rules are deployed, Firestore may still be using the Console starter rules. Do not add real teaching content until the rules in `firestore.rules` are published.

### 6. Deploy Security Rules and indexes

Install is already covered by `npm install`. Then:

```powershell
npx firebase login
npx firebase use --add
```

Select the new project and give it an alias such as `default`. This creates a local `.firebaserc` file. Do not commit account tokens.

Deploy rules and indexes:

```powershell
npx firebase deploy --only firestore:rules,firestore:indexes
```

Confirm in the Console:

- **Firestore > Rules** matches `firestore.rules`.
- **Firestore > Indexes** includes the composite index on `date` descending and `createdAt` descending.
- The `image` field is exempt from indexing.

### 7. Test rules with the emulator

The emulator needs a current JDK. This development machine currently has Java 8, which is not sufficient. Firebase tools 14 warns that Java versions below 21 will lose support.

On a machine with JDK 21 or later:

```powershell
npm run test:rules
```

The test checks public reads, blocked writes by visitors, authorised editor writes, image-size limits, editor-list privacy, and the verb lexicon and publish collections.

To point the website at the emulator during development, set `useFirebaseEmulators = true` in `js/firebase-config.js` and run:

```powershell
npx firebase emulators:start --only auth,firestore
```

## Authorising and removing editors

Only a project administrator should do this, in the Firebase Console.

### Approve an editor

1. Ask the teacher to open the atlas and click **Teacher sign-in** once.
2. In the Firebase Console, open **Authentication > Users**.
3. Copy that person's **User UID**.
4. Open **Firestore > Data**.
5. Create a collection named `editors` if it does not already exist.
6. Create a document whose ID is exactly the User UID.
7. Add a field such as `active` with value `true`. The application only checks that the document exists.
8. Ask the teacher to reload the atlas. Editing controls should appear.

Do not store editor email addresses in publicly readable documents. The `editors` collection is not publicly listable. A signed-in user can read only their own editor document.

### Remove an editor

1. Open **Firestore > Data > editors**.
2. Delete the document whose ID is that person's User UID.
3. Optionally disable or delete the account under **Authentication > Users**.

Removing the editor document immediately removes write access, even if the person remains signed in.

## How documents are stored

```text
places/{objectId}
places/{objectId}/documents/{documentId}
editors/{firebaseUserId}
language/directions
```

A place document can store a teacher-edited `englishName` and a `tags` list. A teacher-added place also stores `custom`, `name`, `extraInfo`, `lat`, `lng`, `createdAt` and `updatedAt`. The `language/directions` document stores the six teacher-entered direction words.

Each document stores sentence, optional image bytes, author, date, and internal timestamps. Images are stored as native Firestore Bytes, not Base64 and not external URLs.

The application retrieves documents only when a place is selected, listens in real time for that place, and unsubscribes when another place is selected or the panel is closed. The first page contains 20 documents, with **Load more** if needed.

## Image processing

Teachers can choose or drop ordinary photographs. The browser:

1. Rejects SVG and undecodable files.
2. Corrects orientation where the browser supports it.
3. Resizes so neither side exceeds 1600 pixels, without upscaling smaller images.
4. Re-encodes as WebP, or JPEG if WebP is unavailable.
5. Aims for about 200 KiB and never stores more than 500 KiB.
6. Removes original metadata, including GPS.

The original file is not uploaded.

## Free-tier usage

Spark plan Firestore allowances currently include:

- 1 GiB stored data
- 50,000 document reads per day
- 20,000 writes per day
- 20,000 deletes per day
- 10 GiB outbound transfer per month

Quotas reset around midnight Pacific time. If a quota is exhausted, the application shows an error and does not pretend the save succeeded.

Public traffic consumes reads. Each selected place downloads its documents, including embedded photographs. A classroom of visitors opening many photographed places can use the daily read allowance quickly. Avoid opening every place in turn merely to keep the service active.

Managed Firestore backups, point-in-time recovery and restore operations are not included in the free Spark plan. Use the in-app export.

## Export and restore

Authorised editors, and local prototype users, can click **Export**. The download is a ZIP file containing:

- `documents.json` with place OBJECTID, document ID, sentence, author, date, timestamps and image metadata
- `manifest.json` linking images to documents
- `english-names.json` with teacher-edited English names
- `place-tags.json` with teacher-added place tags
- `custom-places.json` with teacher-added places
- `language-directions.json` with teacher-entered direction words
- `images/` with the actual photograph files

Keep exported ZIP files in a secure backup location.

This application does not include a one-click restore, because restoration can overwrite public teaching content. To migrate or restore:

1. Configure a Firebase project and deploy the Security Rules.
2. Recreate documents under `places/{objectId}/documents/{documentId}`.
3. Store photographs as Firestore Bytes, with matching MIME type, width, height and byte size.
4. Preserve original `createdAt` values if you are restoring a backup.
5. Check a sample of places in the website before relying on the restored data.

Do not restore into production without explicit confirmation.

## GitHub Pages deployment

The site has not been deployed.

The Pages approval check only blocks deployment. A public GitHub repository exposes committed files even if Pages is off. Keep the repository private and limit access to authorised collaborators until the bundled place data and recordings are approved for public sharing.

Before any public deployment:

1. Obtain approval for the coordinates and attributes in `public/data/`.
2. Configure Firebase and deploy Security Rules.
3. Create a GitHub repository for this project only. Do not use a home-directory repository.
4. Do not commit `data/source/`, service-account keys, or `.env` files.
5. After approval, add `PUBLIC_RELEASE_APPROVED`.
6. In the GitHub repository, open **Settings > Pages** and set the source to **GitHub Actions**.
7. Push to `main`, or run the **Deploy GitHub Pages** workflow.
8. Add the Pages host to Firebase authorised domains.
9. Test the live site as a public visitor and as an authorised editor.
10. Publish the lexicon rules, then publish verbs from the Verb Builder. The **Publish shared verbs** workflow writes `public/data/verbs.json` and deploys Pages. You can also run that workflow by hand.

The workflow builds with `base: './'`, so project sites such as `https://USERNAME.github.io/miriwoong-atlas/` can load CSS, JavaScript and GeoJSON correctly.

## Transferring ownership

When the responsible language organisation is ready to take over:

1. Transfer or share the GitHub repository.
2. In Firebase, open **Project settings > Users and permissions** and add the organisation's Google accounts as owners.
3. Remove temporary developer accounts after the handover is confirmed.
4. Keep the project on the Spark plan unless the organisation later chooses otherwise.
5. Hand over this README, `TEACHER_GUIDE.md`, the original geographical backups, and the latest document export.

## Known limitations

- The public website has not been deployed. Geographical attributes still need cultural review before public release.
- Security Rules have not been emulator-tested on this machine.
- Geographical attributes still need cultural review before public release.
- HEIC photographs are not assumed to work in every browser. Convert them to JPEG or PNG if decoding fails.
- The optional street map uses OpenStreetMap tiles and requires a network connection. The atlas still works without that layer.
- The optional satellite basemap uses Esri World Imagery and requires a network connection. Close-up imagery in this region is available to about zoom 17; further zoom enlarges that imagery so a building or town can fill the screen. Street map and satellite cannot be shown together. Esri World Imagery is subject to Esri terms of use and may require an ArcGIS licence before the atlas is published.
- Text size and background opacity can be changed in **Settings**. Those choices stay in the current browser.
- Local prototype data is limited to one browser.
- There is no automatic restore tool.

## Maintenance notes

- Do not commit `data/source/`.
- Do not commit service-account keys or other administrative secrets.
- The ordinary Firebase web configuration may be included in frontend JavaScript because it is not an administrative secret.
- Do not modify the original geographical datasets.
- Do not invent Miriwoong sentences for testing. Use clearly labelled English test text only.
