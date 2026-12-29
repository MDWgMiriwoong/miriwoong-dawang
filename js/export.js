import JSZip from "jszip";
import { timestampToIso } from "./utils.js";

function extensionFor(mimeType) {
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/png") return "png";
  return "jpg";
}

export async function exportDocuments({
  service,
  placeEnglishService,
  languageDirectionsService,
  placeIds,
  onProgress,
}) {
  const zip = new JSZip();
  const metadata = [];
  const manifest = [];
  const images = zip.folder("images");

  const ids = placeIds?.length ? placeIds : [];
  const localDocuments =
    service.mode === "local" ? await service.getAllDocuments() : null;

  for (const placeId of ids) {
    onProgress?.(`Exporting place ${placeId}…`);
    const documents =
      service.mode === "local"
        ? localDocuments.filter((doc) => doc.placeId === String(placeId))
        : await service.fetchPlaceDocuments(placeId);

    for (const doc of documents) {
      let imageFile = null;
      if (doc.imageBlob) {
        imageFile = `${doc.placeId}_${doc.id}.${extensionFor(doc.imageMimeType)}`;
        images.file(imageFile, doc.imageBlob);
      }
      const record = {
        placeId: doc.placeId,
        documentId: doc.id,
        sentence: doc.sentence,
        author: doc.author,
        date: doc.date,
        createdAt: timestampToIso(doc.createdAt),
        updatedAt: timestampToIso(doc.updatedAt),
        imageFile,
        imageMimeType: doc.imageMimeType,
        imageWidth: doc.imageWidth,
        imageHeight: doc.imageHeight,
        imageSize: doc.imageSize,
      };
      metadata.push(record);
      manifest.push({
        placeId: doc.placeId,
        documentId: doc.id,
        imageFile,
      });
    }
  }

  zip.file("documents.json", JSON.stringify(metadata, null, 2));
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  if (placeEnglishService?.fetchAll) {
    const meta = await placeEnglishService.fetchAll();
    const names = meta?.names instanceof Map ? meta.names : meta;
    zip.file(
      "english-names.json",
      JSON.stringify(
        [...names.entries()].map(([placeId, englishName]) => ({ placeId, englishName })),
        null,
        2
      )
    );
    if (meta?.tagsByPlace instanceof Map) {
      zip.file(
        "place-tags.json",
        JSON.stringify(
          [...meta.tagsByPlace.entries()].map(([placeId, tags]) => ({ placeId, tags })),
          null,
          2
        )
      );
    }
    if (Array.isArray(meta?.customPlaces)) {
      zip.file("custom-places.json", JSON.stringify(meta.customPlaces, null, 2));
    }
  }
  if (languageDirectionsService?.fetch) {
    zip.file(
      "language-directions.json",
      JSON.stringify(await languageDirectionsService.fetch(), null, 2)
    );
  }
  const blob = await zip.generateAsync({ type: "blob" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `miriwoong-atlas-export-${new Date().toISOString().slice(0, 10)}.zip`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
