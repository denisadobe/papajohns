/*
 * Maps for the "Pizzerías" screen (Leaflet + OpenStreetMap tiles, no API key):
 *  - StoresOverviewMap: every pizzería with its delivery area (polygon or radius); paused ones grey
 *  - LocationPicker: search an address or click/drag the pin to set the location, and draw the
 *    delivery area as a polygon (click to add points). Without a polygon the radius is used.
 */
import { useEffect, useRef, useState } from 'react';
import {
  ActionButton, Button, Flex, Text, TextField,
} from '@adobe/react-spectrum';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const GREEN = '#2d5d2a';
const LIME = '#a8c40a';
const GREY = '#9b9b9b';
const SANTIAGO = [-33.44, -70.63];

function pinIcon(color = GREEN) {
  return L.divIcon({
    className: '',
    iconSize: [26, 34],
    iconAnchor: [13, 33],
    html: `<svg width="26" height="34" viewBox="0 0 26 34" xmlns="http://www.w3.org/2000/svg">
      <path d="M13 33s11-10.2 11-19.5A11 11 0 0 0 2 13.5C2 22.8 13 33 13 33z" fill="${color}" stroke="#fff" stroke-width="2"/>
      <circle cx="13" cy="13.5" r="4.5" fill="#fff"/></svg>`,
  });
}

function baseMap(node, center, zoom) {
  const map = L.map(node, { scrollWheelZoom: false }).setView(center, zoom);
  L.tileLayer(TILES, { maxZoom: 19, attribution: ATTRIBUTION }).addTo(map);
  // the map may be created inside a dialog that is still animating
  setTimeout(() => map.invalidateSize(), 250);
  return map;
}

function areaLayer(store, color) {
  if (Array.isArray(store.area) && store.area.length >= 3) {
    return L.polygon(store.area, { color, weight: 2, fillOpacity: 0.12 });
  }
  return L.circle([store.lat, store.lng], {
    radius: Number(store.radiusKm || 0) * 1000, color, weight: 2, fillOpacity: 0.08,
  });
}

/** All pizzerías on one map. */
export function StoresOverviewMap({ stores, onSelect }) {
  const node = useRef(null);
  const map = useRef(null);
  const layer = useRef(null);

  useEffect(() => {
    map.current = baseMap(node.current, SANTIAGO, 11);
    layer.current = L.layerGroup().addTo(map.current);
    return () => map.current.remove();
  }, []);

  useEffect(() => {
    layer.current.clearLayers();
    const bounds = [];
    stores.forEach((s) => {
      if (!Number.isFinite(Number(s.lat)) || !Number.isFinite(Number(s.lng))) return;
      const color = s.open === false ? GREY : GREEN;
      const area = areaLayer(s, color).addTo(layer.current);
      const marker = L.marker([s.lat, s.lng], { icon: pinIcon(color), title: s.name }).addTo(layer.current);
      marker.bindTooltip(`${s.name}${s.open === false ? ' (pausada)' : ''}`);
      marker.on('click', () => onSelect?.(s));
      bounds.push(area.getBounds());
    });
    if (bounds.length) {
      map.current.fitBounds(bounds.reduce((b, x) => b.extend(x), L.latLngBounds(bounds[0])), { padding: [20, 20] });
    }
  }, [stores]);

  return <div ref={node} style={{ height: 320, borderRadius: 6, overflow: 'hidden' }} />;
}

/** Location + delivery area editor for one pizzería. */
export function LocationPicker({
  value, onChange, onPlace, search,
}) {
  const node = useRef(null);
  const map = useRef(null);
  const marker = useRef(null);
  const shape = useRef(null);
  const draft = useRef(null);
  const drawingRef = useRef(false);
  const valueRef = useRef(value);
  const [drawing, setDrawing] = useState(false);
  const [points, setPoints] = useState([]);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  valueRef.current = value;

  const center = () => [Number(value.lat) || SANTIAGO[0], Number(value.lng) || SANTIAGO[1]];

  // create the map once
  useEffect(() => {
    map.current = baseMap(node.current, center(), 14);
    marker.current = L.marker(center(), { icon: pinIcon(), draggable: true }).addTo(map.current);
    marker.current.on('dragend', () => {
      const { lat, lng } = marker.current.getLatLng();
      onChange({ lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 });
    });
    map.current.on('click', (e) => {
      const { lat, lng } = e.latlng;
      if (drawingRef.current) {
        setPoints((p) => [...p, [Math.round(lat * 1e6) / 1e6, Math.round(lng * 1e6) / 1e6]]);
        return;
      }
      onChange({ lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 });
    });
    return () => map.current.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // pin + area follow the form values
  useEffect(() => {
    marker.current.setLatLng(center());
    shape.current?.remove();
    shape.current = areaLayer({ ...value, lat: center()[0], lng: center()[1] }, value.open === false ? GREY : GREEN)
      .addTo(map.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.lat, value.lng, value.radiusKm, value.area, value.open]);

  // polygon being drawn
  useEffect(() => {
    draft.current?.remove();
    if (points.length) {
      draft.current = (points.length >= 3 ? L.polygon(points) : L.polyline(points))
        .setStyle({ color: LIME, weight: 3, dashArray: '6 6' })
        .addTo(map.current);
    }
  }, [points]);

  const startDrawing = () => {
    drawingRef.current = true;
    setDrawing(true);
    setPoints([]);
  };
  const finishDrawing = () => {
    drawingRef.current = false;
    setDrawing(false);
    if (points.length >= 3) onChange({ area: points });
    setPoints([]);
  };
  const cancelDrawing = () => {
    drawingRef.current = false;
    setDrawing(false);
    setPoints([]);
  };

  const runSearch = async () => {
    if (query.trim().length < 3) return;
    setSearching(true);
    try {
      setResults(await search(query.trim()));
    } finally {
      setSearching(false);
    }
  };
  const choose = (s) => {
    setResults([]);
    setQuery(s.label);
    map.current.setView([s.lat, s.lng], 15);
    onChange({ lat: Math.round(s.lat * 1e6) / 1e6, lng: Math.round(s.lng * 1e6) / 1e6 });
    onPlace?.(s);
  };

  const hasArea = Array.isArray(value.area) && value.area.length >= 3;

  return (
    <Flex direction="column" gap="size-100">
      <Flex gap="size-100" alignItems="end">
        <TextField
          label="Buscar dirección"
          value={query}
          onChange={setQuery}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); runSearch(); } }}
          flex
        />
        <Button variant="secondary" onPress={runSearch} isPending={searching}>Buscar</Button>
      </Flex>
      {results.length > 0 && (
        <Flex direction="column" gap="size-50">
          {results.map((s) => (
            <ActionButton key={`${s.lat},${s.lng}`} isQuiet onPress={() => choose(s)}>{s.label}</ActionButton>
          ))}
        </Flex>
      )}
      <div ref={node} style={{ height: 300, borderRadius: 6, overflow: 'hidden', cursor: drawing ? 'crosshair' : 'grab' }} />
      <Flex gap="size-100" alignItems="center" wrap>
        {!drawing && <ActionButton onPress={startDrawing}>{hasArea ? 'Redibujar área de entrega' : 'Dibujar área de entrega'}</ActionButton>}
        {!drawing && hasArea && <ActionButton onPress={() => onChange({ area: null })}>Usar radio en vez del área</ActionButton>}
        {drawing && <Button variant="accent" onPress={finishDrawing} isDisabled={points.length < 3}>{`Terminar área (${points.length} puntos)`}</Button>}
        {drawing && <ActionButton onPress={cancelDrawing}>Cancelar</ActionButton>}
        <Text>
          {drawing
            ? 'Haz clic en el mapa para marcar los puntos del área.'
            : `Clic o arrastra el marcador para ubicar la pizzería. Entrega: ${hasArea ? 'área dibujada' : `radio de ${value.radiusKm} km`}.`}
        </Text>
      </Flex>
    </Flex>
  );
}
