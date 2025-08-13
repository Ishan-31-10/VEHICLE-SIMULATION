import React, { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";


const busIcon = new L.Icon({
  iconUrl: "/bus-stop.png",
  iconSize: [40, 40],
  iconAnchor: [20, 20],
});


function haversine([lat1, lon1], [lat2, lon2]) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// Recenter map to current position
function Recenter({ position }) {
  const map = useMap();
  useEffect(() => {
    if (position) map.setView(position, map.getZoom(), { animate: true });
  }, [position, map]);
  return null;
}

export default function MapView() {
  const [route, setRoute] = useState([]);
  const [coveredPoints, setCoveredPoints] = useState([]);
  const [remainingPoints, setRemainingPoints] = useState([]);
  const [played, setPlayed] = useState(false);
  const [currentPos, setCurrentPos] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [speedMps, setSpeedMps] = useState(0);

  const indexRef = useRef(0);
  const animRef = useRef(null);

  // Load route from JSON
  useEffect(() => {
    fetch("/dummy-route.json")
      .then((res) => res.json())
      .then((data) => {
        const normalized = data.map((pt) => ({
          lat: Number(pt.latitude),
          lng: Number(pt.longitude),
          timestamp: pt.timestamp ? new Date(pt.timestamp).getTime() : null,
        }));
        setRoute(normalized);
        if (normalized.length) {
          const first = [normalized[0].lat, normalized[0].lng];
          setCurrentPos(first);
          setCoveredPoints([first]);
          setRemainingPoints(normalized.map((p) => [p.lat, p.lng]));
        }
      })
      .catch((err) => console.error("Route load error", err));
  }, []);

  // Animation logic
  useEffect(() => {
    if (!played || !route.length) return;

    const step = () => {
      const i = indexRef.current;
      if (i >= route.length - 1) {
        setPlayed(false);
        return;
      }
      const from = route[i];
      const to = route[i + 1];
      const duration =
        from.timestamp && to.timestamp
          ? Math.max(300, to.timestamp - from.timestamp)
          : 1500;

      const t0 = performance.now();
      const animateSegment = (now) => {
        const t = Math.min(1, (now - t0) / duration);
        const lat = from.lat + (to.lat - from.lat) * t;
        const lng = from.lng + (to.lng - from.lng) * t;
        setCurrentPos([lat, lng]);

        // Update covered and remaining paths
        setCoveredPoints((prev) => [...prev, [lat, lng]]);
        setRemainingPoints(route.slice(i + 1).map((p) => [p.lat, p.lng]));

        // Speed calculation
        const traveled = haversine([from.lat, from.lng], [lat, lng]);
        const timeSoFar =
          from.timestamp && to.timestamp
            ? ((to.timestamp - from.timestamp) * t) / 1000
            : (duration * t) / 1000;
        setSpeedMps(traveled / (timeSoFar || 1));

        if (t < 1) {
          animRef.current = requestAnimationFrame(animateSegment);
        } else {
          indexRef.current++;
          setElapsedSec((prev) => prev + (timeSoFar || duration / 1000));
          animRef.current = requestAnimationFrame(step);
        }
      };

      animRef.current = requestAnimationFrame(animateSegment);
    };

    animRef.current = requestAnimationFrame(step);

    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [played, route]);

  // Reset route
  const reset = () => {
    indexRef.current = 0;
    if (route.length) {
      const first = [route[0].lat, route[0].lng];
      setCurrentPos(first);
      setCoveredPoints([first]);
      setRemainingPoints(route.map((p) => [p.lat, p.lng]));
    }
    setElapsedSec(0);
    setSpeedMps(0);
    setPlayed(false);
  };

  const togglePlay = () => {
    if (!route.length) return;
    if (!played && indexRef.current >= route.length - 1) reset();
    setPlayed((p) => !p);
  };

  const posDisplay = currentPos
    ? `${currentPos[0].toFixed(6)}, ${currentPos[1].toFixed(6)}`
    : "--";
  const speedKmph = (speedMps * 3.6).toFixed(1);

  return (
    <div className="map-container" style={{ position: "relative" }}>
      <div className="controls">
        <button onClick={togglePlay}>{played ? "Pause" : "Play"}</button>
        <button onClick={reset}>Reset</button>
        <div className="info">
          <div>
            <strong>Coords:</strong> {posDisplay}
          </div>
          <div>
            <strong>Elapsed:</strong> {Math.round(elapsedSec)}s
          </div>
          <div>
            <strong>Speed:</strong> {speedKmph} km/h
          </div>
        </div>
      </div>

      <MapContainer
        center={currentPos || [0, 0]}
        zoom={15}
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {currentPos && <Marker position={currentPos} icon={busIcon} />}
        {/* Covered path with glow */}
        {remainingPoints.length > 0 && (
          <Polyline
            positions={remainingPoints}
            pathOptions={{ color: "#2563eb", weight: 6 }}
          />
        )}

        {coveredPoints.length > 0 && (
          <Polyline
            positions={coveredPoints}
            pathOptions={{ color: "#6b7280", weight: 6, opacity: 0.4 }}
          />
        )}

        {currentPos && <Marker position={currentPos} icon={busIcon} />}

        <Recenter position={currentPos} />
      </MapContainer>
    </div>
  );
}
