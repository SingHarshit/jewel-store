import { useEffect, useRef, useState } from 'react';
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

const DEFAULT_CENTER = { lat: 26.9124, lng: 75.7873 }; // Jaipur, India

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

/**
 * Renders the live Google Maps delivery location picker ONLY when a real
 * Google Maps API key is configured (VITE_GOOGLE_MAPS_API_KEY or backend GOOGLE_MAPS_API_KEY).
 * Hidden cleanly until then.
 */
export default function GoogleMapLocationPicker({ value, onChange }: GoogleMapLocationPickerProps) {
  const [apiKey, setApiKey] = useState<string | null>(
    (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || null
  );
  const [googleReady, setGoogleReady] = useState(false);
  const [googleFailed, setGoogleFailed] = useState(false);
  const [locating, setLocating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const googleContainerRef = useRef<HTMLDivElement | null>(null);
  const googleSearchRef = useRef<HTMLInputElement | null>(null);
  const googleMapRef = useRef<any>(null);
  const googleMarkerRef = useRef<any>(null);
  const googleGeocoderRef = useRef<any>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    if (apiKey) return;
    let mounted = true;
    appConfigApi
      .get()
      .then((cfg) => {
        if (!mounted) return;
        if (cfg.googleMapsApiKey) setApiKey(cfg.googleMapsApiKey);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [apiKey]);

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

    googleGeocoderRef.current.geocode(
      { location: { lat: fixedLat, lng: fixedLng } },
      (results: any[], status: string) => {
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
      }
    );
  };

  useEffect(() => {
    if (!apiKey || !googleContainerRef.current || googleFailed) return;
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
        if (!cancelled) setGoogleFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [apiKey, googleFailed]);

  // Hide the entire location picker until a real Google Maps API key is configured
  if (!apiKey || googleFailed) return null;

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setErrorMsg('Geolocation is not supported in your browser.');
      return;
    }
    setLocating(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        if (googleMapRef.current && googleMarkerRef.current) {
          googleMapRef.current.setCenter({ lat, lng });
          googleMapRef.current.setZoom(17);
          googleMarkerRef.current.setPosition({ lat, lng });
          reverseGeocodeGoogle(lat, lng);
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setErrorMsg(
          err.code === 1
            ? 'Location access denied. Please allow location permission in your browser.'
            : 'Could not determine your current GPS location.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const hasValidCoords =
    value &&
    Number.isFinite(value.latitude) &&
    Number.isFinite(value.longitude) &&
    (value.latitude !== 0 || value.longitude !== 0);

  return (
    <div className="mt-5 space-y-3 bg-white border border-[#E5E1D8] p-4 rounded-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MapPin size={15} className="text-[#C5A880]" />
          <span className="text-[0.68rem] font-mono uppercase tracking-[0.14em] text-[#141413] font-medium">
            Pin Delivery Location on Google Maps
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

      <p className="text-[0.63rem] text-stone-500 leading-relaxed">
        Click anywhere on the map or drag the pin to your exact doorstep. Your address fields will auto-fill.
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
