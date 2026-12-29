const SEARCH_URL =
  "https://maps.googleapis.com/$rpc/google.internal.maps.mapsjs.v1.MapsJsInternalService/SingleImageSearch";

export const STREET_VIEW_RADIUS_M = 3000;
const NEAR_PLACE_M = 40;

export function distanceMetres(lat1, lng1, lat2, lng2) {
  const earthRadius = 6371000;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLambda = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatStreetViewDistance(metres) {
  if (!Number.isFinite(metres) || metres < 0) {
    return "";
  }
  if (metres < 1000) {
    const rounded = Math.max(10, Math.round(metres / 10) * 10);
    return `${rounded} m`;
  }
  return `${(metres / 1000).toFixed(1)} km`;
}

function isLatLngPair(value) {
  return (
    Array.isArray(value) &&
    value.length >= 4 &&
    value[0] == null &&
    value[1] == null &&
    Number.isFinite(value[2]) &&
    Number.isFinite(value[3]) &&
    value[2] >= -90 &&
    value[2] <= 90 &&
    value[3] >= -180 &&
    value[3] <= 180
  );
}

function findPanoramaLocation(node) {
  if (!Array.isArray(node)) {
    return null;
  }
  if (isLatLngPair(node)) {
    return { lat: node[2], lng: node[3] };
  }
  for (const item of node) {
    const found = findPanoramaLocation(item);
    if (found) {
      return found;
    }
  }
  return null;
}

export function parseStreetViewSearch(payload) {
  if (!Array.isArray(payload)) {
    return null;
  }
  if (payload[0]?.[0] === 5) {
    return null;
  }
  const location = findPanoramaLocation(payload);
  if (!location) {
    return null;
  }
  const panoNode = payload[1]?.[1];
  return {
    lat: location.lat,
    lng: location.lng,
    panoId: Array.isArray(panoNode) ? panoNode[1] || null : null,
    official: Array.isArray(panoNode) ? panoNode[0] === 2 : false,
  };
}

export function streetViewEmbedUrl(lat, lng) {
  const params = new URLSearchParams({
    q: "",
    layer: "c",
    cbll: `${lat},${lng}`,
    cbp: "11,0,0,0,0",
    output: "svembed",
  });
  return `https://maps.google.com/maps?${params.toString()}`;
}

export function streetViewMapsUrl(lat, lng) {
  const viewpoint = `${lat},${lng}`;
  return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(viewpoint)}`;
}

export function streetViewStatusText(placeLat, placeLng, panorama) {
  if (!panorama) {
    return "No Street View imagery within 3 km of this place.";
  }
  const metres = distanceMetres(placeLat, placeLng, panorama.lat, panorama.lng);
  if (metres < NEAR_PLACE_M) {
    return "Imagery at this place.";
  }
  return `Nearest imagery, about ${formatStreetViewDistance(metres)} from this place.`;
}

export async function findNearbyPanorama(lat, lng, { signal } = {}) {
  const body = [
    ["apiv3", null, null, null, "US", null, null, null, null, null, [[false]]],
    [[null, null, lat, lng], STREET_VIEW_RADIUS_M],
    [
      null,
      ["en", "AU"],
      null,
      null,
      null,
      null,
      null,
      null,
      [2],
      null,
      [[[2, true, 2], [3, true, 2], [10, true, 2]]],
    ],
    [[1, 2, 3, 4, 8, 6]],
  ];
  const response = await fetch(SEARCH_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json+protobuf" },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) {
    throw new Error("Street View search failed.");
  }
  return parseStreetViewSearch(await response.json());
}

export function createStreetViewViewer() {
  const dialog = document.getElementById("street-view-dialog");
  const title = document.getElementById("street-view-title");
  const status = document.getElementById("street-view-status");
  const frame = document.getElementById("street-view-frame");
  const mapsLink = document.getElementById("street-view-maps-link");
  const closeBtn = document.getElementById("street-view-close");
  let requestId = 0;
  let abortController = null;

  function resetFrame() {
    frame.hidden = true;
    frame.removeAttribute("src");
    mapsLink.hidden = true;
    mapsLink.removeAttribute("href");
  }

  function close() {
    requestId += 1;
    abortController?.abort();
    abortController = null;
    resetFrame();
    if (dialog.open) {
      dialog.close();
    }
  }

  function showPanorama(lat, lng, statusText) {
    status.textContent = statusText;
    frame.hidden = false;
    frame.src = streetViewEmbedUrl(lat, lng);
    mapsLink.hidden = false;
    mapsLink.href = streetViewMapsUrl(lat, lng);
  }

  closeBtn.addEventListener("click", close);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) {
      close();
    }
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });

  return {
    async open({ lat, lng, placeName }) {
      const currentRequest = ++requestId;
      abortController?.abort();
      abortController = new AbortController();
      title.textContent = placeName ? `Street View: ${placeName}` : "Street View";
      status.textContent = "Looking for Street View within 3 km…";
      resetFrame();
      dialog.showModal();
      closeBtn.focus();

      try {
        const panorama = await findNearbyPanorama(lat, lng, {
          signal: abortController.signal,
        });
        if (currentRequest !== requestId) {
          return;
        }
        if (!panorama) {
          status.textContent = streetViewStatusText(lat, lng, null);
          return;
        }
        showPanorama(panorama.lat, panorama.lng, streetViewStatusText(lat, lng, panorama));
      } catch (error) {
        if (error?.name === "AbortError" || currentRequest !== requestId) {
          return;
        }
        showPanorama(
          lat,
          lng,
          "Nearby search failed. Showing imagery for this place if Google has any."
        );
      }
    },
    close,
  };
}
