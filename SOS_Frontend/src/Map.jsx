import { useEffect, useRef } from "react";
import L from "leaflet";
// markers: [{lat,lng,label,live}]; path: [{lat,lng}]
export default function Map({ markers = [], path = [], height = 320 }) {
  const el = useRef(null), map = useRef(null), layer = useRef(null);
  useEffect(() => {
    map.current = L.map(el.current, { zoomControl: true }).setView([30.73, 76.78], 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { attribution: "© OpenStreetMap" }).addTo(map.current);
    layer.current = L.layerGroup().addTo(map.current);
    return () => map.current.remove();
  }, []);
  useEffect(() => {
    layer.current.clearLayers();
    if (path.length > 1) L.polyline(path.map((p) => [p.lat, p.lng]), { color: "#0f766e", weight: 3 }).addTo(layer.current);
    markers.forEach((m) =>
      L.circleMarker([m.lat, m.lng], { radius: 9, color: "#fff", weight: 3, fillColor: m.live ? "#b91c1c" : "#0f766e", fillOpacity: 1 })
        .bindTooltip(m.label || "").addTo(layer.current));
    const pts = markers.map((m) => [m.lat, m.lng]);
    if (pts.length) map.current.fitBounds(pts, { maxZoom: 16, padding: [40, 40] });
  }, [markers, path]);
  return <div ref={el} style={{ height }} className="map" role="img" aria-label="Live location map" />;
}
