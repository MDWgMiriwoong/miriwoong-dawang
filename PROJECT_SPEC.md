# MASTER PROJECT SPECIFICATION — Miriwoong Interactive Language Atlas

This file records the authoritative requirements for the entire project.

## 1. Project overview

Build a lightweight, publicly accessible, interactive geographical language-learning application for Miriwoong.

The application is intended for Miriwoong language teachers, linguists, learners and members of the public. It should be particularly suitable for classroom teaching using a large screen or projector.

The application displays existing geographical data exported from ArcGIS Pro. Users select geographical points and view documents associated with those locations.

Authorised teachers can dynamically create, edit and delete documents through the application interface.

Each document contains optional Miriwoong sentence text, an optional photograph, a required author and a required date.

All dynamic content, including photographs, must be stored directly in Cloud Firestore.

The target ongoing operating cost is $0 within applicable free service allowances.

The application must not require:

- A credit card.
- A paid Firebase subscription.
- ArcGIS Online.
- A dedicated server.
- Cloudinary.
- Firebase Cloud Storage.
- External image hosting.
- Serverless backend functions.

## 2. Development workflow

Treat this specification as the authoritative requirements for the entire project.

Before implementation:

1. Inspect the existing project directory and supplied geographical datasets.
2. Identify actual attribute names, geometry types, coordinate systems, file sizes and geographical extent.
3. Create `PROJECT_SPEC.md` containing this specification.
4. Create `PROGRESS.md` containing the development stages and a checklist of completed tasks.
5. Create `README.md` containing setup, maintenance and deployment instructions.
6. Implement the application incrementally according to the stages below.
7. Test each stage before proceeding.
8. Update PROGRESS.md after completing each stage.

Do not repeatedly ask the user for information that can be determined by inspecting existing files.

When external account configuration is necessary, provide precise step-by-step instructions.

Do not claim an external service has been configured unless it has actually been configured.

Make sensible implementation decisions independently and document significant decisions.

Avoid unnecessary complexity.

## 3. Technology stack

Use:

- HTML5.
- CSS.
- Modern JavaScript with ES modules.
- Leaflet.js for interactive mapping.
- GeoJSON for static geographical data.
- Cloud Firestore for all persistent dynamic content, including image bytes.
- Firebase Authentication for authorised editor accounts.
- IndexedDB for the initial local prototype.
- Browser Canvas API for automatic image resizing and compression.
- GitHub Pages for public website hosting.
- Git for version control.

Prefer vanilla JavaScript over large frontend frameworks.

Vite may be used for development and production builds if it simplifies Firebase integration.

Configure all production asset paths to work correctly on GitHub Pages.

Do not introduce an external backend or image-storage provider.

## 4. Geographical data

The user will supply static GeoJSON files exported from ArcGIS Pro.

Expected files:

- `data/places.geojson`
- `data/rivers.geojson`
- `data/waterbodies.geojson`

These represent:

- Named geographical locations as point features.
- Rivers and waterways as line features.
- Waterbodies as polygon features.

Inspect the actual files before implementing the map.

Verify that the data uses WGS 84 coordinates.

The geographical data is exported once and treated as static.

Do not provide geographical editing tools.

Do not modify the original geographical datasets.

### Place identifiers

Use the existing ArcGIS OBJECTID attribute as the unique identifier for each geographical point.

Do not require a new identifier to be created in ArcGIS.

Convert OBJECTID values consistently to strings when using them as Firestore document identifiers.

Validate that each point has a unique, non-null OBJECTID.

If identifiers are missing or duplicated, report the issue.

Document that future geographical exports must preserve the existing OBJECTID values.

### Public geographical data

All files deployed through GitHub Pages are publicly accessible.

Inspect geographical attributes and flag potentially sensitive information for human review.

Pay particular attention to original KML popup information and attributes containing cultural knowledge.

If necessary, create sanitised deployment copies of the geographical files while preserving OBJECTID values.

Do not publish the original unsanitised files through GitHub Pages or commit them to a public repository.

Public release of coordinates and attributes requires appropriate approval.

## 5. Conceptual data model

The application has two fundamental entities:

1. Geographical points.
2. Documents associated with geographical points.

Each geographical point can have zero, one or many documents.

Each document belongs to exactly one geographical point.

A document contains:

| Field | Type | Requirement |
|---|---|---|
| Document ID | String | Automatically generated |
| Place OBJECTID | String | Required |
| Sentence | String or null | Optional |
| Image | Binary bytes or null | Optional |
| Author | String | Required |
| Date | Calendar date | Required |

A document may contain:

- Sentence text only.
- An image only.
- Both sentence text and an image.

A document must contain at least a sentence or an image.

The sentence field is intended for Miriwoong text.

Do not include an English translation field.

Do not create separate user-facing sentence and photograph collections.

A document is the fundamental unit of content.

Each document supports a maximum of one image.

Multiple photographs associated with a location can be represented by multiple documents.

### Author and date

The author is a human-readable attribution field.

It must be editable because the person entering the document may not be the original author or contributor.

The date defaults to today's local calendar date but must be editable.

Store the date in YYYY-MM-DD format.

Distinguish the user-facing author and date from internal system metadata.

## 6. Firestore database structure

Use the following structure:

```text
places/
    {objectId}/
        documents/
            {documentId}

editors/
    {firebaseUserId}
```

Each document should contain the following fields:

```javascript
{
    placeId: "42",
    sentence: null,
    image: null,
    imageMimeType: null,
    imageWidth: null,
    imageHeight: null,
    imageSize: null,
    author: "Author name",
    date: "2026-12-29",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
}
```

The example is illustrative.

For documents containing images, the image field must contain native Firestore Bytes.

Use the Firebase JavaScript SDK:

```javascript
Bytes.fromUint8Array(
    new Uint8Array(await compressedBlob.arrayBuffer())
)
```

Do not store images as Base64 strings in Firestore.

Do not store image URLs pointing to external storage.

Use Firestore server timestamps for creation and modification metadata.

Preserve the original creation timestamp when editing a document.

The image metadata fields must be null when no image exists.

The imageSize field represents the actual number of encoded image bytes.

There is no need to duplicate geographical coordinates, place names or river geometries in Firestore.

Do not store private authentication identifiers or email addresses inside publicly readable content documents.

If private audit records are implemented, store them separately with restricted access.

## 7. Automatic image processing

This is a mandatory core feature.

Teachers must be able to select ordinary photographs from their computers or mobile devices without manually resizing or compressing them.

All image processing must occur locally in the browser before writing anything to Firestore.

### Input handling

Support common browser-decodable image formats, including:

- JPEG.
- PNG.
- WebP.

Support other formats only where reliable browser decoding is available.

Do not assume HEIC support across all browsers.

If an image cannot be decoded, provide a clear error message explaining that the user should convert it to JPEG or PNG.

Reject SVG and other potentially executable image formats.

Apply reasonable input file-size and decoded pixel-count limits to protect against excessive memory usage.

Handle malformed images gracefully.

### Image resizing

Automatically resize images so that neither width nor height exceeds 1600 pixels.

Preserve the original aspect ratio.

Never upscale an image smaller than the maximum dimensions.

Respect the original photograph's orientation, including EXIF orientation where supported by the browser's decoding APIs.

Use a high-quality browser image resampling method.

Use Canvas or an equivalent browser-native image-processing API.

### Image compression

Prefer WebP encoding.

Use JPEG as a fallback if WebP encoding is unavailable.

Verify the actual MIME type returned by the browser rather than assuming the requested encoding succeeded.

Use the following default parameters:

- Maximum longest edge: 1600 pixels.
- Target encoded size: 200 KiB, equivalent to 204800 bytes.
- Hard maximum encoded size: 500 KiB, equivalent to 512000 bytes.
- Initial encoding quality: approximately 0.85.
- Minimum preferred encoding quality: approximately 0.55.

Implement an iterative compression algorithm:

1. Decode the original image.
2. Correct its orientation where necessary.
3. Resize it to fit within 1600 by 1600 pixels.
4. Encode it using WebP at approximately 0.85 quality.
5. Measure the actual encoded file size.
6. If it exceeds 200 KiB, progressively reduce encoding quality.
7. If reducing quality is insufficient, progressively reduce image dimensions.
8. Repeat until the target size is achieved or further compression would cause unacceptable quality degradation.
9. Never permit the final encoded image to exceed 500 KiB.
10. If the hard maximum cannot be achieved, reject the image with an understandable error message.

Use sensible iteration limits so that image processing cannot continue indefinitely.

Avoid unnecessarily degrading small images.

The 200 KiB limit is a target, not an absolute requirement. An image between 200 KiB and 500 KiB may be accepted when further compression would significantly reduce its usefulness.

### Metadata removal

Re-encode images through Canvas or an equivalent processing pipeline.

Do not retain original EXIF metadata.

In particular, remove embedded GPS coordinates and unnecessary device metadata.

The original image file must not be uploaded to Firestore.

### Preview

Before saving a document, display the processed image.

The editor should be able to:

- Preview the compressed image.
- Replace it.
- Remove it.
- Cancel document creation.

Optionally display original and compressed file sizes.

Do not require the editor to choose compression settings.

Image processing should be automatic.

### Firestore size constraints

Firestore has a maximum document size of 1 MiB, equivalent to 1048576 bytes.

The application must leave sufficient room for all non-image fields and Firestore document overhead.

Enforce the 500 KiB image limit in both application validation and Firestore Security Rules.

Set reasonable length limits for other fields:

- Sentence: maximum 10000 characters.
- Author: maximum 200 characters.
- Date: exactly 10 characters in YYYY-MM-DD format.

Validate the overall document structure before saving.

Exempt the image field from Firestore indexing.

Provide the required Firestore index configuration file and deployment instructions.

### Image retrieval and display

Retrieve image data using the Firestore SDK.

Convert Firestore Bytes to a Uint8Array.

Construct a Blob using the stored image MIME type.

Create an object URL for displaying the image.

For example:

```javascript
const blob = new Blob(
    [document.image.toUint8Array()],
    { type: document.imageMimeType }
);

const imageUrl = URL.createObjectURL(blob);
```

Revoke object URLs when they are no longer required.

Avoid memory leaks when switching geographical points or replacing images.

Images should:

- Preserve their aspect ratio.
- Fit within their document card.
- Never stretch or distort.
- Open in an enlarged image viewer when clicked.
- Display correctly on mobile devices and classroom projectors.

Do not repeatedly decode unchanged images unnecessarily.

## 8. Map requirements

The map is the central component of the application.

Implement:

- Interactive panning and zooming.
- Automatic initial zoom to the geographical extent of the place points.
- A control to return to the initial geographical extent.
- Rivers displayed as blue lines.
- Waterbodies displayed as light blue polygons.
- Named geographical points displayed as distinguishable markers.
- Miriwoong place names displayed as labels.
- River names displayed where available.
- Appropriate zoom-dependent label visibility.
- Appropriate zoom-dependent geographical layer visibility.
- Independent layer toggles for places, rivers and waterbodies.
- Visual highlighting of the selected geographical point.
- Place-name search.
- Map scale indicator.
- Fullscreen or presentation mode.

Inspect actual attribute names before implementing labels.

Use Miriwoong place names as the primary labels.

Avoid excessive labels at small map scales.

Prioritise geographical clarity and classroom usability.

The map must work using the supplied geographical layers without depending on an external basemap.

An optional external basemap may be included if its usage terms permit the intended application.

Include all required attribution.

Do not implement geographical editing, drawing tools or movable markers.

A later classroom request adds teaching arrows for compass directions and for upstream/downstream on the Ord River. Those arrows are display overlays. They must not modify the original geographical files. General river-flow cartography for every waterway remains out of scope.

## 9. Application interface

Design a clean, modern, geographically focused interface.

The map should occupy most of the available screen.

### Header

Include:

- Application title: Miriwoong Language Atlas.
- Place search.
- Fullscreen or presentation mode.
- Teacher sign-in button.
- Sign-out control when authenticated.

### Place sidebar

When a user clicks a geographical point, open a sidebar containing:

- Miriwoong place name.
- English place name, where present in the geographical data.
- Additional approved place information, where available.
- Number of associated documents, or number currently loaded if pagination is used.
- Associated document cards.
- Add Document button for authorised editors.

The sidebar must be collapsible.

On mobile devices, adapt it into a responsive panel or bottom sheet.

Selecting another point must load the corresponding documents.

### Document cards

Each document card displays:

- Image, if present.
- Miriwoong sentence, if present.
- Author.
- Date.

Do not display empty image placeholders for text-only documents.

Do not display empty text placeholders for image-only documents.

Display Miriwoong text prominently in a large, readable font.

Display author and date as secondary information.

Authorised editors should see edit and delete controls.

Public visitors should not see editing controls.

Sort documents by descending user-facing date, using creation time as a secondary criterion.

### Empty state

If a geographical point has no documents, display a simple message indicating that no documents have been added.

For authorised editors, provide an Add Document button.

## 10. Document creation and editing

When an authorised editor clicks Add Document, open a form containing:

- Sentence: optional multiline text field.
- Image: optional file selection.
- Author: required text field.
- Date: required date picker defaulting to today.
- Save button.
- Cancel button.

Automatically process selected images according to Section 7.

Display image processing progress or a clear processing indicator.

Prevent saving while image processing is incomplete.

Validate that:

- At least a sentence or image is provided.
- Author is not empty.
- Date is valid.
- All field length limits are satisfied.
- Image encoding and size requirements are satisfied.

Trim unnecessary whitespace without altering Miriwoong orthography.

Preserve Unicode characters, punctuation and diacritics.

Do not automatically translate, correct or generate Miriwoong text.

### Editing

When editing an existing document:

- Populate the form with existing values.
- Allow sentence, author and date to be modified.
- Allow the image to be retained, replaced or removed.
- Preserve the original creation timestamp.
- Update the modification timestamp.
- Validate the complete resulting document.

Do not recompress an existing image merely because the sentence or author has been edited.

### Deletion

Require explicit confirmation before deleting a document.

Delete the corresponding Firestore document.

Because image bytes are stored inside the document, deleting the document automatically removes its associated image data from the active database.

No external image cleanup is required.

### Error handling

Display appropriate loading, processing, saving, success and error states.

Prevent duplicate submissions.

Do not report successful cloud persistence until the database confirms the operation.

Handle network failures and exhausted free quotas gracefully.

## 11. Public access and authentication

The application is publicly accessible.

Public visitors can:

- Open the website without signing in.
- Explore the map.
- Select geographical points.
- View documents and photographs.

Public visitors cannot:

- Create documents.
- Edit documents.
- Delete documents.
- Upload photographs.
- Manage editor accounts.

Use Firebase Authentication, preferably Google sign-in.

Signing in with a Google account must not automatically grant editing privileges.

Maintain an explicit list of authorised editors in Firestore.

Index editor records by Firebase user ID.

Only authorised administrators operating through an appropriately secured administrative process may add or remove editors.

For the initial implementation, editor approval may be performed manually through the Firebase Console.

Document the exact procedure.

Do not expose the full editor list publicly.

A signed-in user may retrieve their own editor status where necessary.

Enforce editing permissions through Firestore Security Rules, not merely through hidden interface controls.

## 12. Firestore integration

Use Cloud Firestore Standard edition on the Firebase Spark plan.

Do not enable billing.

Implement:

- Retrieval of documents associated with the selected geographical point.
- Real-time synchronisation.
- Document creation.
- Document editing.
- Document deletion.
- Native Firestore Bytes image storage.
- Firebase Authentication.
- Editor authorisation.
- Security Rules.
- Appropriate error handling.

### Database efficiency

Firestore retrieves complete documents, including embedded images.

Therefore:

- Do not retrieve every document associated with every place on application startup.
- Retrieve documents only when a geographical point is selected.
- Use a real-time listener for the currently selected point.
- Unsubscribe when another point is selected or the sidebar is closed.
- Avoid duplicate active listeners.
- Avoid repeatedly downloading unchanged content.
- Consider initially loading the most recent 20 documents, with a Load More control.
- Use cursor-based pagination rather than offsets.
- Clearly distinguish the number of loaded documents from the total count if pagination is used.

Do not create separate thumbnail documents in the initial implementation.

Do not create unnecessary database reads merely to keep the service active.

Document the implications of public traffic for Firestore's free read and bandwidth allowances.

### Security Rules

Implement rules that:

- Permit public reading of published geographical documents.
- Restrict creation, updating and deletion to explicitly authorised editors.
- Validate allowed fields and required fields.
- Validate field types.
- Enforce sentence and author length limits.
- Require a valid calendar-date string format.
- Require at least a non-empty sentence or a valid image field.
- Require the image field to be either null or Firestore Bytes.
- Enforce the maximum binary image size using the actual byte length, not merely the supplied imageSize metadata.
- Ensure imageSize agrees with the actual binary size.
- Restrict image MIME types to supported formats.
- Validate reasonable image dimension metadata.
- Require consistent null image metadata when no image is present.
- Prevent modification of immutable creation metadata.
- Prevent unauthorised modification of editor records.
- Ensure placeId matches the parent geographical point identifier.

Use the Firebase Emulator Suite to test these rules.

Verify supported Security Rules syntax and byte-size validation against official Firebase documentation.

Do not assume that Security Rules can decode images, inspect image content or independently verify actual pixel dimensions. Client-side image processing and trusted editor access remain necessary.

Do not expose administrative private keys or service-account credentials.

The ordinary Firebase web configuration may be included in frontend JavaScript because it is not an administrative secret.

## 13. Classroom usability

The application should work well on a classroom projector.

Include:

- Large, readable place names.
- Large Miriwoong sentence text.
- High-contrast interface elements.
- Clear geographical markers.
- An uncluttered map.
- Fullscreen mode.
- Enlarged image viewing.
- Responsive sidebar sizing.
- Accessible keyboard navigation.
- Clear focus indicators.

Presentation mode should hide editing controls and prioritise geographical and linguistic content.

Avoid unnecessary dashboards, animations, statistics and decorative elements.

## 14. Data ownership, cultural information and privacy

The application contains material intended for public access.

Do not publish restricted cultural information, sensitive geographical locations or photographs without appropriate permission.

Treat all publicly readable Firestore documents and deployed geographical files as downloadable by members of the public.

Authentication protects editing privileges, not the confidentiality of public content.

Before saving a document, make it clear to the editor that the content will be publicly accessible.

Do not publicly expose editor email addresses or private account information.

Render user-generated text safely.

Do not inject arbitrary HTML from geographical attributes or document fields.

Keep Firebase project ownership suitable for eventual transfer to the responsible language organisation.

## 15. Data portability and backups

Implement an authorised editor or administrator export function.

The export must include:

- Place OBJECTID.
- Document ID.
- Sentence.
- Author.
- Date.
- Creation and modification timestamps.
- Actual image data.
- Image metadata.

Because JSON does not natively represent binary data, image bytes may be converted to Base64 for export purposes only.

Prefer providing a downloadable ZIP archive containing:

- A JSON metadata file.
- Individual image files.
- A manifest linking images to document IDs and place IDs.

A lightweight ZIP library may be used if necessary.

Avoid loading the entire database into memory simultaneously for large exports.

Document how to restore or migrate the exported data.

Do not implement destructive restoration without explicit confirmation and validation.

Keep the original geographical datasets independently backed up.

Do not assume that automated managed Firestore backups are included in the free Spark plan.

## 16. Suggested project structure

```text
miriwoong-atlas/
├── index.html
├── package.json
├── README.md
├── PROJECT_SPEC.md
├── PROGRESS.md
├── .gitignore
├── firebase.json
├── firestore.rules
├── firestore.indexes.json
├── data/
│   ├── places.geojson
│   ├── rivers.geojson
│   └── waterbodies.geojson
├── css/
│   └── styles.css
├── js/
│   ├── app.js
│   ├── map.js
│   ├── documents.js
│   ├── document-editor.js
│   ├── image-processing.js
│   ├── image-viewer.js
│   ├── auth.js
│   ├── firebase-config.js
│   ├── export.js
│   └── utils.js
├── services/
│   ├── local-document-service.js
│   └── firestore-document-service.js
└── tests/
```

Adapt this structure if necessary.

Keep responsibilities separated into sensible modules without excessive abstraction.

## 17. Development stages

### Stage 0 — Inspect and plan

- Inspect geographical datasets.
- Verify geometry types and coordinate systems.
- Identify actual attribute names.
- Verify OBJECTID uniqueness.
- Identify potentially sensitive attributes.
- Determine geographical extent and appropriate initial zoom.
- Create PROJECT_SPEC.md, PROGRESS.md and README.md.
- Establish the project structure.

Completion criterion: the datasets are understood and the implementation plan is documented.

### Stage 1 — Static geographical map

- Initialise Leaflet.
- Load geographical layers.
- Style rivers, waterbodies and points.
- Implement place and river labels.
- Implement zoom-dependent visibility.
- Implement layer toggles.
- Implement place search.
- Implement initial extent and reset controls.

Completion criterion: all geographical layers render correctly without requiring a database.

### Stage 2 — Place selection and document interface

- Implement point selection.
- Implement collapsible place sidebar.
- Display approved place attributes.
- Implement document cards.
- Implement empty states.
- Implement enlarged image viewing.
- Implement responsive layout.

Use temporary test documents only.

Do not invent real Miriwoong sentences.

Completion criterion: clicking a point opens the correct place panel and displays associated test documents.

### Stage 3 — Automatic image processing

- Implement browser-based image decoding.
- Implement automatic resizing.
- Implement WebP encoding and JPEG fallback.
- Implement iterative compression.
- Implement image size validation.
- Implement metadata removal.
- Implement processed-image preview.
- Implement memory cleanup.

Test with:

- Small photographs.
- Large smartphone photographs.
- Portrait images.
- Landscape images.
- Images with EXIF orientation.
- PNG images.
- Unsupported formats.
- Corrupted files.

Completion criterion: ordinary photographs are automatically converted into well-behaved images suitable for Firestore storage.

### Stage 4 — Local document editing prototype

Implement a temporary document service using IndexedDB.

Support:

- Creating documents.
- Editing documents.
- Deleting documents.
- Storing compressed image blobs.
- Author and date fields.
- Document validation.
- Persistence across browser reloads.

Associate documents with geographical OBJECTID values.

Clearly identify local prototype mode.

Do not present prototype data as shared across devices.

Completion criterion: all document-management functionality works locally, including image-only, text-only and combined documents.

### Stage 5 — Firebase project setup

Guide the user through:

1. Creating a Firebase project.
2. Selecting the free Spark plan.
3. Registering a web application.
4. Creating a Cloud Firestore Standard edition database.
5. Selecting an appropriate Australian database location.
6. Enabling Google Authentication.
7. Obtaining the Firebase web configuration.
8. Configuring authorised domains.
9. Preparing Security Rules and index configuration.

Provide exact instructions based on the current Firebase Console.

Explain which values must be supplied.

Do not enable billing.

Do not configure Firebase Cloud Storage.

Completion criterion: the application successfully connects to the user's Firebase project without requiring payment details.

### Stage 6 — Firestore persistence and authentication

Implement and test together:

- Firestore document service.
- Firebase Authentication.
- Authorised editor list.
- Security Rules.
- Real-time document retrieval.
- Document creation, editing and deletion.
- Native Firestore Bytes storage.
- Image reconstruction and display.
- Image field indexing exemption.
- Internal timestamps.
- Database error handling.

Use the Firebase Emulator Suite before enabling production writes.

Test unauthenticated users, authenticated but unauthorised users, and authorised editors.

Do not automatically upload temporary prototype data into production.

Completion criterion: authorised edits persist in Firestore and synchronise across browser windows, while unauthorised users cannot modify content.

### Stage 7 — Optimisation and classroom testing

- Improve map styling.
- Improve label placement.
- Improve document readability.
- Implement presentation mode.
- Test desktop and mobile layouts.
- Test keyboard accessibility.
- Test locations with no documents.
- Test locations with many documents.
- Test large original photographs.
- Test document-size enforcement.
- Test pagination.
- Test network failures.
- Test exhausted quotas.
- Check image object URL cleanup.
- Implement data export including actual images.

Completion criterion: the application is suitable for practical classroom use.

### Stage 8 — GitHub Pages deployment

- Prepare production build.
- Ensure asset paths work under a GitHub Pages repository subdirectory.
- Configure GitHub Pages deployment.
- Configure Firebase authorised domains.
- Deploy and verify Security Rules.
- Deploy and verify index exemptions.
- Verify no administrative secrets are committed.
- Verify all deployed geographical data is approved for public release.
- Test the deployed website as a public visitor.
- Test the deployed website as an authorised editor.

If appropriate, configure GitHub Actions for automatic deployment.

Completion criterion: the application is publicly accessible and production functionality works.

### Stage 9 — Documentation and handover

Update README.md with:

- Project overview.
- Local development instructions.
- Deployment instructions.
- Firebase configuration instructions.
- Editor approval and removal procedures.
- Image-processing specifications.
- Database size and bandwidth considerations.
- Data backup and export procedures.
- Known limitations.
- Free-tier usage considerations.
- Instructions for maintaining geographical data.
- Instructions for transferring project ownership.

Create a concise teacher-facing user guide explaining how to:

- Navigate the map.
- Select a geographical point.
- View documents.
- Sign in.
- Add a document.
- Select a photograph.
- Edit a document.
- Delete a document.

Explain that photographs are automatically resized and compressed.

Completion criterion: another person can maintain and operate the application without relying on the original developer or this conversation.

## 18. Acceptance tests

The final application must satisfy all of the following:

- Supplied geographical layers display correctly.
- Existing OBJECTID values are used consistently.
- Each place can contain zero or more documents.
- Text-only documents can be created.
- Image-only documents can be created.
- Combined text-and-image documents can be created.
- Completely empty documents cannot be created.
- Every document has an author and date.
- No translation field exists.
- Photographs are automatically resized.
- Image aspect ratios are preserved.
- Small images are not upscaled.
- Images are automatically compressed.
- No stored image exceeds 500 KiB.
- No image dimension exceeds 1600 pixels.
- Images are stored as native Firestore Bytes.
- Image fields are excluded from indexing.
- Original photograph metadata is not retained.
- Documents can be edited and deleted.
- Documents persist across browser sessions.
- Documents synchronise across devices.
- Public visitors can view content without logging in.
- Unauthorised users cannot modify content through the interface or direct API requests.
- No administrative secrets are exposed.
- No external image-storage service is required.
- No dedicated backend server is required.
- No paid Firebase plan is required.
- The application works on GitHub Pages.
- The application is usable on desktop, mobile and classroom projection screens.
- Geographical data remains static.
- Backups include actual image data.
- Setup, maintenance and handover instructions are complete.

## 19. Out of scope

Do not implement the following unless explicitly requested later:

- English translations.
- Audio recording, or audio upload by visitors. Static place recordings supplied by the maintainer and stored with the website are included.
- Video uploads.
- Multiple images within a single document.
- External image-storage services.
- Firebase Cloud Storage.
- Cloudinary.
- Serverless backend functions.
- Geographical editing.
- User-created geographical points.
- River-direction arrows for every waterway. Teaching arrows for compass directions and Ord River upstream/downstream were requested later and are included.
- Drawing tools.
- Dictionary integration.
- Morphological analysis.
- Grammatical tagging.
- Quizzes.
- Learner progress tracking.
- Public comments.
- Social networking.
- AI-generated language content.
- Complex content-management workflows.

Keep the initial application focused on geographical points and their associated documents.

## 20. Implementation notes recorded during Stage 0

These notes supplement the specification with findings from the supplied datasets. They do not change the requirements.

- Place labels use the `Name` attribute. English names use `EnglishName`. Additional notes use `ExtraInfo`.
- Authorised teachers can later edit English names, place tags, and the six direction words shown on the compass and Ord River arrows. Those edits are stored in Firestore and do not change the original geographical files.
- Authorised teachers can later add places by entering the name, notes and coordinates themselves. Teacher-added places are stored in Firestore and do not change the original geographical files.
- A later classroom request adds an Ord River upstream/downstream sentence game. It uses places within 3 km of the Ord River, including teacher-added places, and keeps those places at least 5 km apart. The original geographical files stay unchanged.
- Place, river and exported waterbody coordinates are WGS 84 longitude/latitude.
- Place OBJECTIDs are unique and non-null. OBJECTID 79 is absent from the export; this is a gap, not a duplicate.
- The supplied `waterbodies.geojson` was a byte-identical copy of `rivers.geojson`. The correct Lake Argyle polygon was recovered from the local ArcGIS geodatabase without modifying the original supplied files.
- Original unsanitised exports are retained locally in `data/source/` and are excluded from version control.
