import L from "leaflet";
import {
  DIRECTION_GLOSS,
  emptyDirections,
  findOrdArrowPlacements,
  normaliseDirections,
  renderCompass,
} from "./language-directions.js";
import { escapeHtml, placeIdFromObjectId } from "./utils.js";

function labelNode(text, photoUrl, onPhotoError) {
  const node = document.createElement("span");
  node.textContent = text;
  if (photoUrl) {
    const label = document.createElement("span");
    label.className = "game-place-photo-label";
    const photo = document.createElement("img");
    photo.alt = "";
    photo.addEventListener("error", () => {
      photo.remove();
      label.classList.remove("game-place-photo-label");
      if (label.isConnected) {
        onPhotoError();
      }
    }, { once: true });
    photo.src = photoUrl;
    label.append(photo, node);
    return label;
  }
  return node;
}

const PLACE_LABEL_ZOOM = 10;
const RIVER_LABEL_ZOOM = 11;
const MINOR_RIVER_ZOOM = 8;

function named(value) {
  const text = (value || "").trim();
  return text || null;
}

function riverStyle(feature, zoom) {
  const perennial = feature.properties?.Perennial === "Perennial";
  const baseWeight = perennial ? 2.8 : 2.1;
  const zoomBoost = zoom >= 11 ? 1.2 : zoom >= 9 ? 0.6 : 0.2;
  return {
    color: "#1d6fa5",
    weight: baseWeight + zoomBoost,
    opacity: 0.92,
  };
}

const WATER_STYLE = {
  color: "#4f93b8",
  weight: 1,
  fillColor: "#9fd0ea",
  fillOpacity: 0.75,
};

const WATER_STYLE_SATELLITE = {
  color: "#d7f1ff",
  weight: 2,
  fillColor: "#9fd0ea",
  fillOpacity: 0.12,
};

export async function createAtlasMap({ onPlaceSelected, audioPlaceIds }) {
  const map = L.map("map", {
    zoomControl: true,
    attributionControl: true,
    minZoom: 7,
    maxZoom: 19,
  });

  const streetLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  });

  const satelliteLayer = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
      maxNativeZoom: 17,
      maxZoom: 19,
      attribution:
        'Powered by <a href="https://www.esri.com">Esri</a> | Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community',
    }
  );

  const [places, rivers, waterbodies] = await Promise.all([
    fetch(`${import.meta.env.BASE_URL}data/places.geojson`).then((r) => r.json()),
    fetch(`${import.meta.env.BASE_URL}data/rivers.geojson`).then((r) => r.json()),
    fetch(`${import.meta.env.BASE_URL}data/waterbodies.geojson`).then((r) => r.json()),
  ]);

  const placeFeatures = places.features.slice();
  const originalPlaceIds = new Set(
    placeFeatures.map((feature) => placeIdFromObjectId(feature.properties.OBJECTID))
  );
  const placesById = new Map();
  for (const feature of placeFeatures) {
    placesById.set(placeIdFromObjectId(feature.properties.OBJECTID), feature);
  }

  const waterLayer = L.geoJSON(waterbodies, {
    style: WATER_STYLE,
    onEachFeature(feature, layer) {
      const name = named(feature.properties?.Name);
      if (name) {
        layer.bindTooltip(labelNode(name), {
          permanent: true,
          direction: "center",
          className: "water-label",
        });
      }
    },
  }).addTo(map);

  const riverLayer = L.geoJSON(rivers, {
    style: (feature) => riverStyle(feature, map.getZoom()),
    onEachFeature(feature, layer) {
      const name = named(feature.properties?.Name);
      if (name) {
        layer.bindTooltip(labelNode(name), {
          sticky: true,
          className: "river-label",
        });
      }
    },
  }).addTo(map);

  const riverLabelLayer = L.layerGroup().addTo(map);
  const compassEl = document.getElementById("direction-compass");
  const riverDirectionLayer = L.layerGroup().addTo(map);
  const riverPlacements = findOrdArrowPlacements(rivers);
  let directionsVisible = true;
  let riversVisible = true;
  let languageDirections = emptyDirections();

  function riverDirectionIcon(kind, bearing, word) {
    const language = word
      ? `<span class="direction-word">${escapeHtml(word)}</span>`
      : "";
    return L.divIcon({
      className: "river-direction-icon",
      html: `<div class="river-direction">
        <div class="river-direction-arrow" style="transform: rotate(${bearing}deg)"></div>
        <div class="river-direction-text">${language}<span class="direction-gloss">${DIRECTION_GLOSS[kind]}</span></div>
      </div>`,
      iconSize: [132, 72],
      iconAnchor: [18, 36],
    });
  }

  function refreshRiverDirectionMarkers() {
    riverDirectionLayer.clearLayers();
    for (const kind of ["downstream", "upstream"]) {
      const placement = riverPlacements[kind];
      if (!placement) {
        continue;
      }
      const marker = L.marker([placement.lat, placement.lng], {
        interactive: false,
        keyboard: false,
        icon: riverDirectionIcon(kind, placement.bearing, languageDirections[kind]),
      });
      marker.addTo(riverDirectionLayer);
    }
  }

  function refreshDirections() {
    if (compassEl) {
      compassEl.hidden = !directionsVisible;
      renderCompass(compassEl, languageDirections);
    }
    const showRiverArrows = directionsVisible && riversVisible;
    if (showRiverArrows) {
      if (!map.hasLayer(riverDirectionLayer)) {
        riverDirectionLayer.addTo(map);
      }
      refreshRiverDirectionMarkers();
    } else if (map.hasLayer(riverDirectionLayer)) {
      map.removeLayer(riverDirectionLayer);
    }
  }

  refreshDirections();
  const longestByName = new Map();
  for (const feature of rivers.features) {
    const name = named(feature.properties?.Name);
    if (!name) {
      continue;
    }
    const length = feature.properties?.Shape_Length || estimateLength(feature.geometry);
    const current = longestByName.get(name);
    if (!current || length > current.length) {
      longestByName.set(name, { feature, length });
    }
  }

  function estimateLength(geometry) {
    const coords =
      geometry.type === "LineString"
        ? geometry.coordinates
        : geometry.coordinates.flat();
    let total = 0;
    for (let i = 1; i < coords.length; i += 1) {
      const dx = coords[i][0] - coords[i - 1][0];
      const dy = coords[i][1] - coords[i - 1][1];
      total += Math.hypot(dx, dy);
    }
    return total;
  }

  function refreshRiverLabels() {
    riverLabelLayer.clearLayers();
    if (map.getZoom() < RIVER_LABEL_ZOOM || !map.hasLayer(riverLayer)) {
      return;
    }
    for (const { feature } of longestByName.values()) {
      const coords =
        feature.geometry.type === "LineString"
          ? feature.geometry.coordinates
          : feature.geometry.coordinates[0];
      const mid = coords[Math.floor(coords.length / 2)];
      L.marker([mid[1], mid[0]], {
        interactive: false,
        icon: L.divIcon({
          className: "river-label",
          html: escapeHtml(named(feature.properties.Name)),
        }),
      }).addTo(riverLabelLayer);
    }
  }

  const markerById = new Map();
  const placeLayer = L.layerGroup().addTo(map);
  const audioIds = audioPlaceIds instanceof Set ? audioPlaceIds : new Set(audioPlaceIds || []);
  let selectedId = null;
  let placeIsVisible = () => true;
  let gameMode = null;
  let savedView = null;
  let draftMarker = null;
  let placingPlace = false;

  function placeNameFor(id) {
    return placesById.get(id)?.properties?.Name || "";
  }

  function gameLabelFor(id) {
    if (!gameMode) {
      return placeNameFor(id);
    }
    if (gameMode.placedNames.has(id)) {
      return gameMode.placedNames.get(id);
    }
    if (gameMode.labelledIds.has(id)) {
      return placeNameFor(id);
    }
    return "";
  }

  function markerIcon(selected, hasAudio, extraClasses = [], large = false) {
    const classes = ["place-marker", ...extraClasses];
    if (selected) {
      classes.push("selected");
    }
    if (hasAudio) {
      classes.push("has-audio");
    }
    const size = large ? (selected ? 30 : 26) : selected ? 20 : 16;
    return L.divIcon({
      className: "",
      html: `<div class="${classes.join(" ")}"></div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
    });
  }

  function refreshMarkerAppearance(id) {
    const marker = markerById.get(id);
    if (!marker) {
      return;
    }
    const extra = [];
    if (gameMode) {
      extra.push("is-game");
    }
    if (gameMode?.highlights.get(id) === "correct") {
      extra.push("is-correct");
    }
    if (gameMode?.highlights.get(id) === "wrong") {
      extra.push("is-wrong");
    }
    if (gameMode?.highlights.get(id) === "main") {
      extra.push("is-main");
    }
    if (gameMode?.highlights.get(id) === "reference") {
      extra.push("is-reference");
    }
    const selected = gameMode ? gameMode.highlights.has(id) : selectedId === id;
    marker.setIcon(markerIcon(selected, audioIds.has(id), extra, Boolean(gameMode)));
    const visibleName = gameLabelFor(id);
    const unnamed = Boolean(gameMode) && !visibleName;
    const title = unnamed
      ? "Unnamed place"
      : audioIds.has(id)
        ? `${visibleName || placeNameFor(id)}, recording available`
        : visibleName || placeNameFor(id);
    marker.options.title = title;
    marker.options.alt = unnamed ? "Unnamed place" : visibleName || placeNameFor(id);
    const element = marker.getElement();
    if (element) {
      element.title = title;
      element.setAttribute("aria-label", title);
    }
    const photoUrl = visibleName ? gameMode?.labelPhotos.get(id) : null;
    marker.setTooltipContent(
      labelNode(visibleName || placeNameFor(id), photoUrl, () => marker.getTooltip().update())
    );
  }

  function refreshAllMarkerAppearance() {
    for (const id of markerById.keys()) {
      refreshMarkerAppearance(id);
    }
  }

  function markerIsShown(id) {
    const onBoard = gameMode ? gameMode.boardIds.has(id) : placeIsVisible(id);
    return onBoard && placeLayer.hasLayer(markerById.get(id));
  }

  function applyPlaceVisibility() {
    for (const [id, marker] of markerById.entries()) {
      const visible = gameMode ? gameMode.boardIds.has(id) : placeIsVisible(id);
      if (visible && !placeLayer.hasLayer(marker)) {
        marker.addTo(placeLayer);
      } else if (!visible && placeLayer.hasLayer(marker)) {
        placeLayer.removeLayer(marker);
      }
    }
    refreshAllMarkerAppearance();
    refreshPlaceLabels();
  }

  function refreshGameLabels() {
    for (const [id, marker] of markerById.entries()) {
      const label = gameLabelFor(id);
      if (!markerIsShown(id) || !label || !map.hasLayer(placeLayer)) {
        marker.closeTooltip();
        continue;
      }
      marker.openTooltip();
    }
  }

  function refreshPlaceLabels() {
    if (gameMode) {
      refreshGameLabels();
      return;
    }
    const zoomOk = map.getZoom() >= PLACE_LABEL_ZOOM && map.hasLayer(placeLayer);
    const occupied = [];
    const entries = [...markerById.entries()].sort((a, b) => {
      if (a[0] === selectedId) return -1;
      if (b[0] === selectedId) return 1;
      return 0;
    });
    for (const [id, marker] of entries) {
      if (!markerIsShown(id) || (!zoomOk && id !== selectedId) || !map.hasLayer(placeLayer)) {
        marker.closeTooltip();
        continue;
      }
      const point = map.latLngToContainerPoint(marker.getLatLng());
      const collision = occupied.some(
        (other) => Math.abs(other.x - point.x) < 92 && Math.abs(other.y - point.y) < 26
      );
      if (collision && id !== selectedId) {
        marker.closeTooltip();
      } else {
        marker.openTooltip();
        occupied.push(point);
      }
    }
  }

  function addMarkerForFeature(feature) {
    const id = placeIdFromObjectId(feature.properties.OBJECTID);
    const [lng, lat] = feature.geometry.coordinates;
    const hasAudio = audioIds.has(id);
    const marker = L.marker([lat, lng], {
      icon: markerIcon(false, hasAudio),
      keyboard: true,
      title: hasAudio ? `${feature.properties.Name}, recording available` : feature.properties.Name,
      alt: feature.properties.Name,
    });
    marker.bindTooltip(labelNode(feature.properties.Name), {
      permanent: true,
      direction: "top",
      offset: [0, -10],
      className: "place-label",
    });
    marker.on("click", () => {
      if (placingPlace) {
        return;
      }
      if (gameMode?.onMarkerClick) {
        gameMode.onMarkerClick(id);
        return;
      }
      onPlaceSelected(id);
    });
    marker.addTo(placeLayer);
    markerById.set(id, marker);
    return marker;
  }

  function upsertPlaceFeature(feature) {
    const id = placeIdFromObjectId(feature.properties.OBJECTID);
    const existingIndex = placeFeatures.findIndex(
      (item) => placeIdFromObjectId(item.properties.OBJECTID) === id
    );
    if (existingIndex >= 0) {
      placeFeatures[existingIndex] = feature;
    } else {
      placeFeatures.push(feature);
    }
    placesById.set(id, feature);
    const [lng, lat] = feature.geometry.coordinates;
    const marker = markerById.get(id);
    if (marker) {
      marker.setLatLng([lat, lng]);
      marker.setTooltipContent(labelNode(feature.properties.Name));
      refreshMarkerAppearance(id);
    } else {
      addMarkerForFeature(feature);
    }
    applyPlaceVisibility();
  }

  function removePlaceFeature(placeId) {
    const id = placeIdFromObjectId(placeId);
    if (originalPlaceIds.has(id)) {
      return;
    }
    const marker = markerById.get(id);
    if (marker) {
      placeLayer.removeLayer(marker);
      markerById.delete(id);
    }
    placesById.delete(id);
    const index = placeFeatures.findIndex(
      (item) => placeIdFromObjectId(item.properties.OBJECTID) === id
    );
    if (index >= 0) {
      placeFeatures.splice(index, 1);
    }
    if (selectedId === id) {
      selectedId = null;
    }
    applyPlaceVisibility();
  }

  for (const feature of placeFeatures) {
    addMarkerForFeature(feature);
  }

  const placeBounds = L.latLngBounds(
    placeFeatures.map((feature) => [
      feature.geometry.coordinates[1],
      feature.geometry.coordinates[0],
    ])
  );
  map.fitBounds(placeBounds.pad(0.08));
  const initialBounds = map.getBounds();

  L.control.scale({ imperial: false, metric: true }).addTo(map);

  function updateZoomDependentLayers() {
    const zoom = map.getZoom();
    riverLayer.setStyle((feature) => riverStyle(feature, zoom));
    if (map.hasLayer(riverLayer)) {
      riverLayer.eachLayer((layer) => {
        const show = zoom >= MINOR_RIVER_ZOOM || layer.feature.properties?.Perennial === "Perennial";
        layer.setStyle({
          opacity: show ? riverStyle(layer.feature, zoom).opacity : 0,
        });
      });
    }
    refreshPlaceLabels();
    refreshRiverLabels();
  }

  map.on("zoomend", updateZoomDependentLayers);
  map.on("moveend", updateZoomDependentLayers);
  updateZoomDependentLayers();

  function setLayerVisible(layer, visible) {
    if (visible) {
      layer.addTo(map);
    } else {
      map.removeLayer(layer);
    }
    updateZoomDependentLayers();
  }

  document.getElementById("toggle-places").addEventListener("change", (event) => {
    setLayerVisible(placeLayer, event.target.checked);
  });
  document.getElementById("toggle-rivers").addEventListener("change", (event) => {
    riversVisible = event.target.checked;
    setLayerVisible(riverLayer, riversVisible);
    setLayerVisible(riverLabelLayer, riversVisible);
    refreshDirections();
  });
  document.getElementById("toggle-directions").addEventListener("change", (event) => {
    directionsVisible = event.target.checked;
    refreshDirections();
  });
  document.getElementById("toggle-waterbodies").addEventListener("change", (event) => {
    setLayerVisible(waterLayer, event.target.checked);
  });
  const streetToggle = document.getElementById("toggle-basemap");
  const satelliteToggle = document.getElementById("toggle-satellite");

  function applyBasemap(kind) {
    const showStreet = kind === "street";
    const showSatellite = kind === "satellite";
    streetToggle.checked = showStreet;
    satelliteToggle.checked = showSatellite;
    if (showStreet) {
      streetLayer.addTo(map);
    } else {
      map.removeLayer(streetLayer);
    }
    if (showSatellite) {
      satelliteLayer.addTo(map);
    } else {
      map.removeLayer(satelliteLayer);
    }
    waterLayer.setStyle(showSatellite ? WATER_STYLE_SATELLITE : WATER_STYLE);
    map.getContainer().classList.toggle("has-satellite", showSatellite);
    updateZoomDependentLayers();
  }

  streetToggle.addEventListener("change", (event) => {
    applyBasemap(event.target.checked ? "street" : "none");
  });
  satelliteToggle.addEventListener("change", (event) => {
    applyBasemap(event.target.checked ? "satellite" : "none");
  });
  applyBasemap("satellite");
  document.getElementById("reset-extent-btn").addEventListener("click", () => {
    map.fitBounds(initialBounds);
  });

  return {
    map,
    get places() {
      return placeFeatures;
    },
    get rivers() {
      return rivers;
    },
    placesById,
    isOriginalPlace(placeId) {
      return originalPlaceIds.has(placeIdFromObjectId(placeId));
    },
    upsertPlace(feature) {
      upsertPlaceFeature(feature);
    },
    removePlace(placeId) {
      removePlaceFeature(placeId);
    },
    syncCustomPlaces(features) {
      const nextIds = new Set(
        (features || []).map((feature) => placeIdFromObjectId(feature.properties.OBJECTID))
      );
      for (const feature of [...placeFeatures]) {
        const id = placeIdFromObjectId(feature.properties.OBJECTID);
        if (!originalPlaceIds.has(id) && !nextIds.has(id)) {
          removePlaceFeature(id);
        }
      }
      for (const feature of features || []) {
        const id = placeIdFromObjectId(feature.properties.OBJECTID);
        if (!originalPlaceIds.has(id)) {
          upsertPlaceFeature(feature);
        }
      }
    },
    setPlacingPlace(active) {
      placingPlace = Boolean(active);
      map.getContainer().classList.toggle("is-placing-place", placingPlace);
    },
    isPlacingPlace() {
      return placingPlace;
    },
    setDraftPlace(lat, lng) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return;
      }
      if (draftMarker) {
        draftMarker.setLatLng([lat, lng]);
      } else {
        draftMarker = L.marker([lat, lng], {
          icon: markerIcon(true, false, ["is-draft"]),
          keyboard: false,
          interactive: false,
          title: "New place",
          alt: "New place",
        }).addTo(map);
      }
    },
    clearDraftPlace() {
      if (draftMarker) {
        map.removeLayer(draftMarker);
        draftMarker = null;
      }
    },
    selectPlace(placeId, { moveMap = true } = {}) {
      const previousId = selectedId;
      selectedId = placeId;
      if (previousId) {
        refreshMarkerAppearance(previousId);
      }
      const marker = markerById.get(placeId);
      if (marker) {
        refreshMarkerAppearance(placeId);
        if (moveMap) {
          map.setView(marker.getLatLng(), Math.max(map.getZoom(), 11));
        }
      }
      refreshPlaceLabels();
    },
    placeNameVisible(placeId) {
      return Boolean(gameLabelFor(placeIdFromObjectId(placeId)));
    },
    clearSelection() {
      const previousId = selectedId;
      selectedId = null;
      if (previousId) {
        refreshMarkerAppearance(previousId);
      }
      refreshPlaceLabels();
    },
    enterGameMode({ onMarkerClick } = {}) {
      if (!gameMode) {
        savedView = {
          center: map.getCenter(),
          zoom: map.getZoom(),
        };
      }
      gameMode = {
        boardIds: new Set(),
        labelledIds: new Set(),
        placedNames: new Map(),
        labelPhotos: new Map(),
        highlights: new Map(),
        onMarkerClick: typeof onMarkerClick === "function" ? onMarkerClick : null,
      };
      applyPlaceVisibility();
    },
    setGameBoard({
      boardIds = [],
      labelledIds = [],
      placedNames = {},
      labelPhotos = {},
      highlights = {},
    } = {}) {
      if (!gameMode) {
        return;
      }
      gameMode.boardIds = new Set([...boardIds].map((id) => placeIdFromObjectId(id)));
      gameMode.labelledIds = new Set([...labelledIds].map((id) => placeIdFromObjectId(id)));
      gameMode.placedNames = new Map(
        Object.entries(placedNames).map(([id, name]) => [placeIdFromObjectId(id), String(name)])
      );
      gameMode.labelPhotos = new Map(
        Object.entries(labelPhotos).map(([id, url]) => [placeIdFromObjectId(id), url])
      );
      gameMode.highlights = new Map(
        Object.entries(highlights).map(([id, kind]) => [placeIdFromObjectId(id), kind])
      );
      applyPlaceVisibility();
    },
    fitPlaces(placeIds, { animate = false, paddingTopLeft, paddingBottomRight } = {}) {
      const latLngs = [...placeIds]
        .map((id) => markerById.get(placeIdFromObjectId(id))?.getLatLng())
        .filter(Boolean);
      if (!latLngs.length) {
        return;
      }
      map.invalidateSize();
      if (latLngs.length === 1) {
        map.setView(latLngs[0], 12, { animate });
      } else {
        map.fitBounds(L.latLngBounds(latLngs), {
          paddingTopLeft: paddingTopLeft || [48, 168],
          paddingBottomRight: paddingBottomRight || [48, 72],
          maxZoom: 13,
          animate,
        });
      }
      refreshPlaceLabels();
    },
    nearestPlaceId(containerPoint, maxDistance = 42) {
      if (!gameMode || !containerPoint) {
        return null;
      }
      let nearestId = null;
      let nearestDistance = maxDistance;
      for (const id of gameMode.boardIds) {
        const marker = markerById.get(id);
        if (!marker || !markerIsShown(id)) {
          continue;
        }
        const point = map.latLngToContainerPoint(marker.getLatLng());
        const distance = point.distanceTo(containerPoint);
        if (distance <= nearestDistance) {
          nearestDistance = distance;
          nearestId = id;
        }
      }
      return nearestId;
    },
    clientPointToContainerPoint(clientX, clientY) {
      const rect = map.getContainer().getBoundingClientRect();
      return L.point(clientX - rect.left, clientY - rect.top);
    },
    exitGameMode() {
      if (!gameMode) {
        return;
      }
      gameMode = null;
      applyPlaceVisibility();
      map.invalidateSize();
      if (savedView) {
        map.setView(savedView.center, savedView.zoom, { animate: false });
        savedView = null;
      }
      refreshPlaceLabels();
    },
    isGameMode() {
      return Boolean(gameMode);
    },
    hasAudio(placeId) {
      return audioIds.has(String(placeId));
    },
    setPlaceVisibility(predicate) {
      placeIsVisible = typeof predicate === "function" ? predicate : () => true;
      applyPlaceVisibility();
    },
    setLanguageDirections(next) {
      languageDirections = normaliseDirections(next);
      refreshDirections();
    },
    isPlaceVisible(placeId) {
      return placeIsVisible(placeIdFromObjectId(placeId));
    },
    searchPlaces(query, englishNameFor, tagsFor) {
      const q = query.trim().toLowerCase();
      if (!q) {
        return [];
      }
      return placeFeatures
        .filter((feature) => {
          const id = placeIdFromObjectId(feature.properties.OBJECTID);
          if (!placeIsVisible(id)) {
            return false;
          }
          const name = (feature.properties.Name || "").toLowerCase();
          const english = (
            englishNameFor ? englishNameFor(feature) : feature.properties.EnglishName || ""
          ).toLowerCase();
          const tags = (tagsFor ? tagsFor(feature) : []).join(" ").toLowerCase();
          return name.includes(q) || english.includes(q) || tags.includes(q);
        })
        .slice(0, 12);
    },
    invalidate() {
      map.invalidateSize();
    },
  };
}
