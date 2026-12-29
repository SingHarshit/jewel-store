import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Crosshair, ExternalLink, Search, Loader2, X, AlertCircle } from 'lucide-react';
import { appConfigApi } from '../../services/api';

export interface SelectedMapLocation {
  latitude: number;
  longitude: number;
  mapAddress: string;
  googleMapsUrl: string;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
}

interface GoogleMapLocationPickerProps {
  value: SelectedMapLocation | null;
  onChange: (loc: SelectedMapLocation | null) => void;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: Record<string, string>;
}

const DEFAULT_CENTER = { lat: 26.9124, lng: 75.7873 }; // Jaipur, India

function createPinIcon() {
  return L.divIcon({
    className: 'heliora-map-pin',
    html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#141413;border:2px solid #C5A880;transform:rotate(-45deg);box-shadow:0 3px 10px rgba(0,0,0,0.35);display:flex;align-items:center;justify-content:center;">
      <div style="width:8px;height:8px;border-radius:50%;background:#C5A880;transform:rotate(45deg);"></div>
    </div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });
}

function loadGoogleMapsScript(apiKey: string): Promise<void> {
  if (window.google?.maps) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-google-maps-loader="true"]'
    );
    if (existing) {
      if (window.google?.maps) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Could not load Google Maps script.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMapsLoader = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google Maps.'));
    document.head.appendChild(script);
  });
}

function parseGoogleAddressComponents(components: any[] = []) {
  const get = (type: string) =>
    components.find((c) => Array.isArray(c.types) && c.types.includes(type))?.long_name || '';

  const streetNumber = get('street_number');
  const route = get('route');
  const sublocality = get('sublocality_level_1') || get('sublocality') || get('neighborhood');
  const premise = get('premise') || get('point_of_interest');
  const streetParts = [premise, [streetNumber, route].filter(Boolean).join(' '), sublocality].filter(Boolean);

  return {
    street: streetParts.join(', '),
    city: get('locality') || get('administrative_area_level_2') || '',
    state: get('administrative_area_level_1') || '',
    postalCode: get('postal_code') || '',
    country: get('country') || 'India',
  };
}

function parseNominatimAddress(addr: Record<string, string> = {}) {
  const streetParts = [
    addr.house_number,
    addr.road || addr.pedestrian || addr.street,
    addr.neighbourhood || addr.suburb || addr.residential || addr.village,
  ].filter(Boolean);

  return {
    street: streetParts.join(', '),
    city: addr.city || addr.town || addr.county || addr.state_district || '',
    state: addr.state || '',
    postalCode: addr.postcode || '',
    country: addr.country || 'India',
  };
}

function parseCoordsFromInput(raw: string): { lat: number; lng: number } | null {
  const text = raw.trim();
  if (!text) return null;
  const patterns = [
    /@(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /[?&](?:q|ll|query)=(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/,
    /^\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)\s*$/,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) {
      const lat = Number(m[1]);
      const lng = Number(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) {
        return { lat, lng };
      }
    }
  }
  return null;
}

export default function GoogleMapLocationPicker({ value, onChange }: GoogleMapLocationPickerProps) {
  const [apiKey, setApiKey] = useState<string | null>(
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || null
  );
  const [configChecked, setConfigChecked] = useState(Boolean(apiKey));
  const [googleReady, setGoogleReady] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reverseBusy, setReverseBusy] = useState(false);

  const googleContainerRef = useRef<HTMLDivElement | null>(null);
  const googleSearchRef = useRef<HTMLInputElement | null>(null);
  const googleMapRef = useRef<any>(null);
  const googleMarkerRef = useRef<any>(null);
  const googleGeocoderRef = useRef<any>(null);

  const leafletContainerRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const leafletMarkerRef = useRef<L.Marker | null>(null);

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const useGoogleMode = Boolean(apiKey && !googleError);

  // Check backend runtime config for GOOGLE_MAPS_API_KEY if not baked in at build time
  useEffect(() => {
    if (apiKey) return;
    let mounted = true;
    appConfigApi
      .get()
      .then((cfg) => {
        if (!mounted) return;
        if (cfg.googleMapsApiKey) setApiKey(cfg.googleMapsApiKey);
      })
      .finally(() => {
        if (mounted) setConfigChecked(true);
      });
    return () => {
      mounted = false;
    };
  }, [apiKey]);

  const reverseGeocodeNominatim = async (lat: number, lng: number) => {
    const fixedLat = Number(lat.toFixed(6));
    const fixedLng = Number(lng.toFixed(6));
    const googleMapsUrl = `https://www.google.com/maps?q=${fixedLat},${fixedLng}`;
    setReverseBusy(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${fixedLat}&lon=${fixedLng}&addressdetails=1`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (!res.ok) throw new Error('Reverse geocoding failed');
      const data = await res.json();
      const parsed = parseNominatimAddress(data?.address);
      onChangeRef.current({
        latitude: fixedLat,
        longitude: fixedLng,
        mapAddress: data?.display_name || `${fixedLat.toFixed(5)}, ${fixedLng.toFixed(5)}`,
        googleMapsUrl,
        ...parsed,
      });
    } catch {
      onChangeRef.current({
        latitude: fixedLat,
        longitude: fixedLng,
        mapAddress: `Pinned Location (${fixedLat.toFixed(5)}, ${fixedLng.toFixed(5)})`,
        googleMapsUrl,
      });
    } finally {
      setReverseBusy(false);
    }
  };

  const reverseGeocodeGoogle = (lat: number, lng: number) => {
    const fixedLat = Number(lat.toFixed(6));
    const fixedLng = Number(lng.toFixed(6));
    const googleMapsUrl = `https://www.google.com/maps?q=${fixedLat},${fixedLng}`;
    if (!googleGeocoderRef.current) {
      onChangeRef.current({
        latitude: fixedLat,
        longitude: fixedLng,
        mapAddress: `${fixedLat.toFixed(5)}, ${fixedLng.toFixed(5)}`,
        googleMapsUrl,
      });
      return;
    }

    googleGeocoderRef.current.geocode({ location: { lat: fixedLat, lng: fixedLng } }, (results: any[], status: string) => {
      if (status === 'OK' && Array.isArray(results) && results[0]) {
        const parsed = parseGoogleAddressComponents(results[0].address_components);
        onChangeRef.current({
          latitude: fixedLat,
          longitude: fixedLng,
          mapAddress: results[0].formatted_address || `${fixedLat.toFixed(5)}, ${fixedLng.toFixed(5)}`,
          googleMapsUrl,
          ...parsed,
        });
      } else {
        onChangeRef.current({
          latitude: fixedLat,
          longitude: fixedLng,
          mapAddress: `${fixedLat.toFixed(5)}, ${fixedLng.toFixed(5)}`,
          googleMapsUrl,
        });
      }
    });
  };

  // Mode A: Official Google Maps JS API (when GOOGLE_MAPS_API_KEY is configured)
  useEffect(() => {
    if (!apiKey || !googleContainerRef.current || googleError) return;
    let cancelled = false;

    loadGoogleMapsScript(apiKey)
      .then(() => {
        if (cancelled || !googleContainerRef.current || !window.google?.maps) return;
        const maps = window.google.maps;
        const startCenter = value
          ? { lat: value.latitude, lng: value.longitude }
          : DEFAULT_CENTER;

        const map = new maps.Map(googleContainerRef.current, {
          center: startCenter,
          zoom: value ? 16 : 12,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });

        const marker = new maps.Marker({
          position: startCenter,
          map,
          draggable: true,
          title: 'Drag to your exact delivery location',
        });

        googleMapRef.current = map;
        googleMarkerRef.current = marker;
        googleGeocoderRef.current = new maps.Geocoder();

        map.addListener('click', (e: any) => {
          const lat = e.latLng.lat();
          const lng = e.latLng.lng();
          marker.setPosition({ lat, lng });
          reverseGeocodeGoogle(lat, lng);
        });

        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (!pos) return;
          reverseGeocodeGoogle(pos.lat(), pos.lng());
        });

        if (maps.places?.Autocomplete && googleSearchRef.current) {
          const autocomplete = new maps.places.Autocomplete(googleSearchRef.current, {
            fields: ['formatted_address', 'geometry', 'address_components'],
          });
          autocomplete.bindTo('bounds', map);
          autocomplete.addListener('place_changed', () => {
            const place = autocomplete.getPlace();
            if (!place?.geometry?.location) return;
            const lat = place.geometry.location.lat();
            const lng = place.geometry.location.lng();
            map.setCenter({ lat, lng });
            map.setZoom(16);
            marker.setPosition({ lat, lng });
            const parsed = parseGoogleAddressComponents(place.address_components);
            onChangeRef.current({
              latitude: Number(lat.toFixed(6)),
              longitude: Number(lng.toFixed(6)),
              mapAddress: place.formatted_address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
              googleMapsUrl: `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`,
              ...parsed,
            });
          });
        }

        setGoogleReady(true);
      })
      .catch(() => {
        if (!cancelled) setGoogleError('Falling back to free interactive map.');
      });

    return () => {
      cancelled = true;
    };
  }, [apiKey, googleError]);

  // Mode B: Keyless Live Interactive Map (Leaflet + OpenStreetMap + Nominatim geocoding)
  // Generates exact https://www.google.com/maps?q=lat,lng pin links with zero API key needed!
  useEffect(() => {
    if (!configChecked || useGoogleMode || !leafletContainerRef.current) return;
    if (leafletMapRef.current) return;

    const startLat = value?.latitude || DEFAULT_CENTER.lat;
    const startLng = value?.longitude || DEFAULT_CENTER.lng;

    const map = L.map(leafletContainerRef.current, {
      center: [startLat, startLng],
      zoom: value ? 16 : 12,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([startLat, startLng], {
      draggable: true,
      icon: createPinIcon(),
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      void reverseGeocodeNominatim(e.latlng.lat, e.latlng.lng);
    });

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      void reverseGeocodeNominatim(pos.lat, pos.lng);
    });

    leafletMapRef.current = map;
    leafletMarkerRef.current = marker;

    // Ensure proper layout inside animated modal
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 250);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      leafletMapRef.current = null;
      leafletMarkerRef.current = null;
    };
  }, [configChecked, useGoogleMode]);

  const moveMapPin = (lat: number, lng: number, zoom = 16) => {
    if (useGoogleMode && googleMapRef.current && googleMarkerRef.current) {
      googleMapRef.current.setCenter({ lat, lng });
      googleMapRef.current.setZoom(zoom);
      googleMarkerRef.current.setPosition({ lat, lng });
      reverseGeocodeGoogle(lat, lng);
    } else if (leafletMapRef.current && leafletMarkerRef.current) {
      leafletMapRef.current.setView([lat, lng], zoom, { animate: true });
      leafletMarkerRef.current.setLatLng([lat, lng]);
      void reverseGeocodeNominatim(lat, lng);
    }
  };

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported in your browser.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        moveMapPin(pos.coords.latitude, pos.coords.longitude, 17);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setErrorMsg(
          err.code === 1
            ? 'Location access denied. Allow location permission in your browser, or search your address / click on the map below.'
            : 'Could not determine your current GPS location.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSearchAddress = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    setSearchResults([]);

    // Also allow pasting a Google Maps share link or raw "lat, lng"
    const coords = parseCoordsFromInput(trimmed);
    if (coords) {
      moveMapPin(coords.lat, coords.lng, 16);
      setSearchQuery('');
      return;
    }
    if (/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|([a-z]+\.)?google\.[a-z.]+\/maps)/i.test(trimmed)) {
      onChange({
        latitude: value?.latitude ?? 0,
        longitude: value?.longitude ?? 0,
        mapAddress: 'Shared Google Maps Location Link',
        googleMapsUrl: trimmed,
      });
      setSearchQuery('');
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(trimmed)}&addressdetails=1&limit=5`,
        { headers: { 'Accept-Language': 'en' } }
      );
      if (!res.ok) throw new Error('Search unavailable');
      const data = (await res.json()) as NominatimResult[];
      if (!Array.isArray(data) || data.length === 0) {
        setErrorMsg('No matching place found. Try a nearby landmark, colony, city, or PIN code.');
      } else {
        setSearchResults(data);
      }
    } catch {
      setErrorMsg('Could not search right now. Click directly on the map or use Live GPS Location.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (item: NominatimResult) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    setSearchResults([]);
    setSearchQuery(item.display_name);
    if (leafletMapRef.current && leafletMarkerRef.current) {
      leafletMapRef.current.setView([lat, lng], 16, { animate: true });
      leafletMarkerRef.current.setLatLng([lat, lng]);
    }
    const parsed = parseNominatimAddress(item.address);
    onChange({
      latitude: Number(lat.toFixed(6)),
      longitude: Number(lng.toFixed(6)),
      mapAddress: item.display_name,
      googleMapsUrl: `https://www.google.com/maps?q=${lat.toFixed(6)},${lng.toFixed(6)}`,
      ...parsed,
    });
  };

  const hasValidCoords =
    value &&
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    (value.latitude !== 0 || value.longitude !== 0);

  return (
    <div className="space-y-3 bg-white border border-[#E5E1D8] p-4 rounded-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin size={15} className="text-[#C5A880]" />
          <span className="text-[0.68rem] font-mono uppercase tracking-[0.14em] text-[#141413] font-medium">
            Pin Delivery Location on Live Map
          </span>
        </div>
        <button
          type="button"
          onClick={handleUseCurrentLocation}
          disabled={locating}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#141413] text-[#141413] text-[0.62rem] font-mono uppercase tracking-wider hover:bg-[#141413] hover:text-[#F3F1EC] transition-colors disabled:opacity-50"
        >
          {locating ? <Loader2 size={12} className="animate-spin" /> : <Crosshair size={12} />}
          {locating ? 'Locating...' : 'Use Live GPS'}
        </button>
      </div>

      {/* Mode A: Official Google Maps JS API */}
      {useGoogleMode && (
        <div className="space-y-2">
          <div className="relative">
            <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
            <input
              ref={googleSearchRef}
              type="text"
              placeholder="Search your building, street, or landmark on Google Maps..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-[#E5E1D8] focus:border-[#141413] outline-none bg-[#FAF9F5]"
            />
          </div>
          <div className="relative w-full h-60 rounded-sm overflow-hidden border border-[#E5E1D8] bg-[#F3F1EC]">
            <div ref={googleContainerRef} className="w-full h-full" />
            {!googleReady && (
              <div className="absolute inset-0 flex items-center justify-center bg-[#FAF9F5]/85 text-xs font-mono text-stone-500 gap-2">
                <Loader2 size={14} className="animate-spin" /> Loading Google Map...
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mode B: Free Live Interactive Map (zero API key required) */}
      {configChecked && !useGoogleMode && (
        <div className="space-y-2">
          <div className="relative">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleSearchAddress();
                    }
                  }}
                  placeholder="Search area, street, landmark, PIN code — or paste a Google Maps link"
                  className="w-full pl-8 pr-3 py-2 text-xs border border-[#E5E1D8] focus:border-[#141413] outline-none bg-[#FAF9F5]"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSearchAddress()}
                disabled={searching}
                className="px-3.5 py-2 bg-[#141413] text-[#F3F1EC] text-[0.62rem] font-mono uppercase tracking-wider hover:opacity-90 disabled:opacity-50"
              >
                {searching ? <Loader2 size={12} className="animate-spin" /> : 'Search'}
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="absolute z-[500] left-0 right-0 mt-1 bg-white border border-[#E5E1D8] shadow-lg max-h-48 overflow-y-auto divide-y divide-[#F0ECE1]">
                {searchResults.map((item) => (
                  <button
                    key={item.place_id}
                    type="button"
                    onClick={() => handleSelectSearchResult(item)}
                    className="w-full text-left px-3 py-2 text-xs hover:bg-[#FAF9F5] transition-colors flex items-start gap-2"
                  >
                    <MapPin size={12} className="text-[#C5A880] flex-shrink-0 mt-0.5" />
                    <span className="text-[#2B2926] leading-snug">{item.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="relative w-full h-60 rounded-sm overflow-hidden border border-[#E5E1D8] bg-[#F3F1EC]">
            <div ref={leafletContainerRef} className="w-full h-full z-0" />
            {reverseBusy && (
              <div className="absolute top-2 right-2 z-[400] bg-white/95 border border-[#E5E1D8] px-2.5 py-1 text-[0.62rem] font-mono text-[#141413] flex items-center gap-1.5 shadow-sm">
                <Loader2 size={11} className="animate-spin" /> Fetching address...
              </div>
            )}
          </div>
        </div>
      )}

      <p className="text-[0.63rem] text-stone-500 leading-relaxed">
        Click anywhere on the map, drag the pin to your exact doorstep, or tap <strong>Use Live GPS</strong>. Your address fields auto-fill and a direct <strong>Google Maps pin link</strong> is saved for delivery &amp; pickup.
      </p>

      {errorMsg && (
        <div className="flex items-start gap-2 text-[0.68rem] text-red-700 bg-red-50 border border-red-200 px-3 py-2">
          <AlertCircle size={13} className="flex-shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {value && (
        <div className="flex items-start justify-between gap-3 bg-[#F0FBF4] border border-[#BCE5CC] px-3 py-2.5 text-xs">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-[#146C3B] font-semibold text-[0.68rem] uppercase tracking-wider font-mono">
              <MapPin size={12} /> Delivery Pin Attached
            </div>
            <p className="text-[#2B2926] text-xs break-words">{value.mapAddress}</p>
            <div className="flex items-center flex-wrap gap-3 pt-0.5">
              {hasValidCoords && (
                <span className="font-mono text-[0.62rem] text-stone-600">
                  {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
                </span>
              )}
              <a
                href={value.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[0.65rem] font-semibold text-[#146C3B] underline"
              >
                Open in Google Maps <ExternalLink size={10} />
              </a>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onChange(null)}
            className="p-1 text-stone-500 hover:text-red-700 transition-colors"
            aria-label="Clear map location"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
