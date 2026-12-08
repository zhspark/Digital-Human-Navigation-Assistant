'use client'

import { Compass, LocateFixed, MapPin, Navigation } from 'lucide-react'
import type { GeoJSON, Map as LeafletMap, Marker as LeafletMarker } from 'leaflet'
import { useEffect, useRef, useState } from 'react'
import { getDeviceLocation } from '@/lib/device-location'

export type Point = { name: string; address?: string; lat: number; lng: number }

export type NavigatorMapProps = {
  destination: Point | null
  initialLocation: { lat: number; lng: number }
  onLocationChange: (location: { lat: number; lng: number }) => void
  onDestinationChange: (destination: Point) => void
  onAsk: (question: string) => void
}

function formatRouteSummary(distanceMeters: number, durationSeconds: number): string {
  if (!Number.isFinite(distanceMeters) || distanceMeters <= 0) return ''
  const distanceLabel =
    distanceMeters >= 1000
      ? `${(distanceMeters / 1000).toFixed(1)} km`
      : `${Math.round(distanceMeters)} m`
  const minutes = Math.max(1, Math.round(durationSeconds / 60))
  return `${distanceLabel} · 约 ${minutes} 分钟`
}

export default function NavigatorMap({
  destination,
  initialLocation,
  onLocationChange,
  onDestinationChange,
  onAsk,
}: NavigatorMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<LeafletMap | null>(null)
  const userMarkerRef = useRef<LeafletMarker | null>(null)
  const destinationMarkerRef = useRef<LeafletMarker | null>(null)
  const routeLayerRef = useRef<GeoJSON | null>(null)
  const leafletRef = useRef<typeof import('leaflet') | null>(null)
  const onDestinationChangeRef = useRef(onDestinationChange)
  const [userLocation, setUserLocation] = useState(initialLocation)
  const [mapReady, setMapReady] = useState(false)
  const [locating, setLocating] = useState(false)
  const [locationError, setLocationError] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)
  const [routeSummary, setRouteSummary] = useState<string>('')
  const [routeError, setRouteError] = useState<string | null>(null)

  useEffect(() => {
    onDestinationChangeRef.current = onDestinationChange
  }, [onDestinationChange])

  useEffect(() => {
    setUserLocation(initialLocation)
  }, [initialLocation.lat, initialLocation.lng])

  useEffect(() => {
    let cancelled = false

    void import('leaflet')
      .then((L) => {
        if (cancelled || !containerRef.current || mapRef.current) return
        leafletRef.current = L
        const map = L.map(containerRef.current, {
          attributionControl: true,
          zoomControl: false,
        }).setView([userLocation.lat, userLocation.lng], 14)

        // 高德地图矢量瓦片（GCJ-02 坐标系）
        L.tileLayer(
          'https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}',
          {
            subdomains: ['1', '2', '3', '4'],
            attribution: '© 高德地图',
            maxZoom: 18,
          },
        ).addTo(map)

        L.control.zoom({ position: 'bottomright' }).addTo(map)
        map.on('click', ({ latlng }) => {
          onDestinationChangeRef.current({
            name: 'Dropped pin',
            lat: latlng.lat,
            lng: latlng.lng,
          })
        })
        mapRef.current = map
        setMapError(null)
        setMapReady(true)
        window.setTimeout(() => map.invalidateSize(), 50)
      })
      .catch(() => setMapError('高德地图加载失败，请检查网络连接后重试。'))

    return () => {
      cancelled = true
      mapRef.current?.remove()
      mapRef.current = null
      leafletRef.current = null
    }
  }, [])

  const locateUser = async () => {
    setLocating(true)
    try {
      const next = await getDeviceLocation()
      setLocationError(false)
      setUserLocation(next)
      onLocationChange(next)
      mapRef.current?.flyTo([next.lat, next.lng], 15)
    } catch {
      setLocationError(true)
    } finally {
      setLocating(false)
    }
  }

  useEffect(() => {
    if (mapReady) void locateUser()
  }, [mapReady])

  useEffect(() => {
    const L = leafletRef.current
    const map = mapRef.current
    if (!L || !map) return

    userMarkerRef.current?.remove()
    userMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], {
      interactive: false,
      icon: L.divIcon({
        className: 'leaflet-user-marker-shell',
        html: '<div class="user-map-marker"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
      }),
    }).addTo(map)
  }, [mapReady, userLocation.lat, userLocation.lng])

  useEffect(() => {
    const L = leafletRef.current
    const map = mapRef.current
    if (!L || !map) return

    destinationMarkerRef.current?.remove()
    routeLayerRef.current?.remove()
    destinationMarkerRef.current = null
    routeLayerRef.current = null
    setRouteSummary('')
    setRouteError(null)
    if (!destination) return

    const marker = L.marker([destination.lat, destination.lng], {
      draggable: true,
      icon: L.divIcon({
        className: 'leaflet-destination-marker-shell',
        html: '<div class="destination-map-marker"><span>V</span></div>',
        iconSize: [38, 38],
        iconAnchor: [19, 38],
      }),
    }).addTo(map)
    marker.on('dragend', () => {
      const next = marker.getLatLng()
      onDestinationChangeRef.current({
        name: 'Dropped pin',
        lat: next.lat,
        lng: next.lng,
      })
    })
    destinationMarkerRef.current = marker

    const routeController = new AbortController()
    const originParam = `${userLocation.lng},${userLocation.lat}`
    const destParam = `${destination.lng},${destination.lat}`

    void fetch(
      `/api/route?origin=${encodeURIComponent(originParam)}&destination=${encodeURIComponent(destParam)}`,
      { signal: routeController.signal },
    )
      .then(async (response) => {
        const data = (await response.json()) as {
          geometry?: Parameters<typeof L.geoJSON>[0]
          distance?: number
          duration?: number
          error?: string
        }
        if (!response.ok || !data.geometry) {
          throw new Error(data.error || '路线规划失败')
        }
        return data
      })
      .then((data) => {
        if (routeController.signal.aborted || !data.geometry) return
        const route = L.geoJSON(data.geometry, {
          style: { color: '#4dbb8c', weight: 6, opacity: 0.92 },
        }).addTo(map)
        routeLayerRef.current = route
        setRouteSummary(formatRouteSummary(data.distance ?? 0, data.duration ?? 0))
        map.fitBounds(route.getBounds(), { padding: [44, 44], maxZoom: 16 })
      })
      .catch((err: unknown) => {
        if (routeController.signal.aborted) return
        setRouteError(err instanceof Error ? err.message : '路线规划不可用')
        map.flyTo([destination.lat, destination.lng], 15)
      })

    return () => routeController.abort()
  }, [destination, mapReady, userLocation.lat, userLocation.lng])

  return (
    <div className="map-canvas-wrap">
      <div className="map-canvas" ref={containerRef} />
      {mapError && (
        <div className="map-error" role="status">
          <MapPin size={20} />
          <strong>Map unavailable</strong>
          <span>{mapError}</span>
        </div>
      )}
      <div className="map-floating-tools">
        <button
          className={locationError ? 'location-error' : ''}
          onClick={() => void locateUser()}
          aria-label={locationError ? 'Location unavailable, try again' : 'Locate me'}
        >
          <LocateFixed size={20} className={locating ? 'spin' : ''} />
        </button>
        <button
          onClick={() => onAsk('What attractions are nearby?')}
          aria-label="Find nearby attractions"
        >
          <Compass size={20} />
        </button>
      </div>
      <div className="map-status-pill">
        {destination ? <Navigation size={15} /> : <MapPin size={15} />}
        {destination
          ? routeSummary
            ? `${destination.name} · ${routeSummary}`
            : routeError
              ? `${destination.name} · ${routeError}`
              : `Heading to ${destination.name} · drag pin to adjust`
          : locationError
            ? 'Location unavailable · tap locate to retry'
            : 'Tap the map to drop a pin'}
      </div>
    </div>
  )
}
