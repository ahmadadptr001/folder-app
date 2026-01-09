// BiayaPerjalanan.jsx (diperbaiki: parsing, unit, originIsCurrent, perhitungan tarif)
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Alert, Animated, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import 'react-native-url-polyfill/auto';
import BottomInfoCard from '../../components/BottomInfoCard';
import { AuthContext } from '../../lib/AuthProvider';
import { createRide } from '../../lib/perbaruiStatus';
import { getPlaceDetails } from '../../lib/place';
import { getRoute } from '../../lib/routeMapbox';
import { darkMapStyle } from '../../styles/darkMapStyle';

// Socket helpers
import {
    emitCustomerLocation,
    getSocket,
    initSocket,
    joinRide,
    offLocationUpdate,
    onLocationUpdate,
    waitForConnect,
} from '../../lib/socket';

// location
import * as Location from 'expo-location';

// suppressOffline helper
import PinCar from '../../components/icons/PinCar';
import { setSuppressOffline } from '../../lib/suppressOffline';

/* -------------------------
   Helpers: parsing & normalize
   ------------------------- */
const toNumberOrNull = (v) => {
    if (v === null || v === undefined) return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const s = String(v).trim();
    if (!s) return null;
    // remove non-numeric except comma/dot/minus
    const cleaned = s.replace(/[^\d.,\-]/g, '').replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
};

/**
 * Normalize route coords to { latitude, longitude } for Polyline
 */
const normalizeRouteCoords = (coords = []) => {
    if (!Array.isArray(coords)) return [];
    return coords
        .map((p) => {
            const lat = toNumberOrNull(p.latitude ?? p.lat ?? p[0]);
            const lng = toNumberOrNull(p.longitude ?? p.lng ?? p[1]);
            if (lat == null || lng == null) return null;
            return { latitude: lat, longitude: lng };
        })
        .filter(Boolean);
};

/**
 * Parse distance to kilometers robustly.
 * Accepts:
 * - number (meters or km) -> heuristics: if > 1000 assume meters
 * - object { value, unit } or { distance, unit }
 * - string "12 km" or "1,200 m"
 */
const parseDistanceToKm = (raw) => {
    if (raw == null) return null;

    // object with numeric value + unit
    if (typeof raw === 'object') {
        const val = toNumberOrNull(
            raw.value ?? raw.distance ?? raw.distance_value ?? null
        );
        const unit = (raw.unit ?? raw.unit_text ?? '').toLowerCase();
        if (val != null) {
            if (unit.includes('m') && !unit.includes('km')) return val / 1000;
            if (unit.includes('km')) return val;
            // fallback: if value > 1000 assume meters
            return val > 1000 ? val / 1000 : val;
        }
    }

    // string like "12 km" or "1.2 km" or "1200 m"
    if (typeof raw === 'string') {
        const s = raw.toLowerCase();
        const n = toNumberOrNull(s);
        if (n == null) return null;
        if (s.includes('km')) return n;
        if (s.includes('m')) return n >= 1000 ? n / 1000 : n / 1000;
        // fallback: if number > 1000 assume meters
        return n > 1000 ? n / 1000 : n;
    }

    // number: ambiguous — assume meters if > 1000, else treat as km if <= 1000 and likely already km
    if (typeof raw === 'number') {
        if (raw > 1000) return raw / 1000;
        // if small number (<1000) could be km already; assume it's km
        return raw;
    }

    return null;
};

/**
 * Parse duration to minutes robustly.
 * Accepts:
 * - number (seconds or minutes) -> heuristics: if > 1800 assume seconds
 * - object { value, unit } or { duration, unit }
 * - string "12 min" or "1 hour"
 */
const parseDurationToMinutes = (raw) => {
    if (raw == null) return null;

    if (typeof raw === 'object') {
        const val = toNumberOrNull(
            raw.value ?? raw.duration ?? raw.duration_value ?? null
        );
        const unit = (raw.unit ?? raw.unit_text ?? '').toLowerCase();
        if (val != null) {
            if (unit.includes('s') && !unit.includes('m')) return val / 60;
            if (unit.includes('min') || unit.includes('m')) return val;
            if (unit.includes('h')) return val * 60;
            // fallback: if value > 1800 assume seconds
            return val > 1800 ? val / 60 : val;
        }
    }

    if (typeof raw === 'string') {
        const s = raw.toLowerCase();
        const n = toNumberOrNull(s);
        if (n == null) return null;
        if (s.includes('hour') || s.includes('hr') || s.includes('jam'))
            return n * 60;
        if (s.includes('min') || s.includes('menit') || s.includes('m'))
            return n;
        if (s.includes('s') || s.includes('detik')) return n / 60;
        // fallback: if number > 1800 assume seconds
        return n > 1800 ? n / 60 : n;
    }

    if (typeof raw === 'number') {
        // if large number assume seconds
        return raw > 1800 ? raw / 60 : raw;
    }

    return null;
};

/* -------------------------
   Fare calculation
   ------------------------- */
/**
 * computeFare
 * - baseFare: fixed start fee
 * - perKm: per kilometer
 * - perMin: per minute
 * - rounding: round to nearest 100 (or currency unit)
 */
function computeFare(distanceKm, durationMin, opts = {}) {
    const baseFare = opts.baseFare ?? 3000; // Rp
    const perKm = opts.perKm ?? 2500; // Rp per km
    const perMin = opts.perMin ?? 200; // Rp per minute
    const minFare = opts.minFare ?? 5000; // minimum charge
    const roundTo = opts.roundTo ?? 100; // round to nearest 100

    const d = Number(distanceKm ?? 0);
    const t = Number(durationMin ?? 0);

    let fare = baseFare + d * perKm + t * perMin;
    if (fare < minFare) fare = minFare;

    // round to nearest `roundTo`
    // if (roundTo > 1) {
    //     fare = Math.round(fare / roundTo) * roundTo;
    // } else {
    //     fare = Math.round(fare);
    // }

    fare = Math.floor(fare / 500) * 500;
    return Math.max(0, Math.floor(fare));
}

/* -------------------------
   Component
   ------------------------- */
const BiayaPerjalanan = () => {
    const page = useRouter();
    const { user } = useContext(AuthContext);

    const {
        latitude,
        longitude,
        destLat,
        destLng,
        destPlaceId,
        rideId: initialRideId,
        distance: distParam,
        duration: durParam,
        isCurrent: originIsCurrentParam,
    } = useLocalSearchParams();

    const data = useLocalSearchParams();

    // parse incoming params safely
    const originLatParam = toNumberOrNull(latitude);
    const originLngParam = toNumberOrNull(longitude);
    const destinationLat = toNumberOrNull(destLat) ?? 0;
    const destinationLng = toNumberOrNull(destLng) ?? 0;

    // parse originIsCurrent param (string 'true'/'false' or boolean)
    const originIsCurrent =
        originIsCurrentParam === true || originIsCurrentParam === 'true';

    const [routeCoords, setRouteCoords] = useState([]);
    const [distanceKm, setDistanceKm] = useState(
        distParam != null ? parseDistanceToKm(distParam) : null
    );
    const [durationMin, setDurationMin] = useState(
        durParam != null ? parseDurationToMinutes(durParam) : null
    );

    const [routeOrigin, setRouteOrigin] = useState(null);
    const [routeDestination, setRouteDestination] = useState(null);

    // user marker: if originIsCurrent true -> will be updated by watcher; otherwise static initial coords
    const [userCoords, setUserCoords] = useState(
        originLatParam != null && originLngParam != null
            ? { lat: originLatParam, lng: originLngParam }
            : null
    );

    const [driverLocation, setDriverLocation] = useState(null);
    const mapRef = useRef(null);

    const scaleAnim = useRef(new Animated.Value(1)).current;

    // ride state
    const [rideId, setRideId] = useState(initialRideId ?? null);

    // follow driver flag (default false — camera won't jump to driver)
    const [followDriver, setFollowDriver] = useState(false);

    // watcher ref for customer location
    const watchRemRef = useRef(null);
    const driverLocHandlerRef = useRef(null);

    // animation loop
    useEffect(() => {
        const loop = Animated.loop(
            Animated.sequence([
                Animated.timing(scaleAnim, {
                    toValue: 1.1,
                    duration: 800,
                    useNativeDriver: true,
                }),
                Animated.timing(scaleAnim, {
                    toValue: 1,
                    duration: 800,
                    useNativeDriver: true,
                }),
            ])
        );
        loop.start();
        return () => loop.stop();
    }, [scaleAnim]);

    // listen for driver location updates (register once)
    useEffect(() => {
        const onLoc = (payload) => {
            try {
                const { role, coords, rideId: payloadRideId } = payload || {};
                if (
                    payloadRideId &&
                    rideId &&
                    String(payloadRideId) !== String(rideId)
                ) {
                    return;
                }
                if (
                    role === 'driver' &&
                    coords &&
                    coords.lat != null &&
                    coords.lng != null
                ) {
                    const lat = toNumberOrNull(coords.lat);
                    const lng = toNumberOrNull(coords.lng);
                    if (lat != null && lng != null) {
                        setDriverLocation({ latitude: lat, longitude: lng });
                    }
                }
            } catch (err) {
                console.warn('onLoc handler error', err);
            }
        };

        driverLocHandlerRef.current = onLoc;
        onLocationUpdate(onLoc);

        return () => {
            try {
                if (driverLocHandlerRef.current)
                    offLocationUpdate(driverLocHandlerRef.current);
            } catch {}
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rideId]);

    // fetch place details
    useEffect(() => {
        if (!destPlaceId) return;
        let mounted = true;
        (async () => {
            try {
                const place = await getPlaceDetails(destPlaceId);
                if (mounted && place) setRouteDestination(place);
            } catch (err) {
                console.error('getPlaceDetails error:', err);
            }
        })();
        return () => {
            mounted = false;
        };
    }, [destPlaceId]);

    // fetch route if needed
    useEffect(() => {
        let mounted = true;
        const fetchRoute = async () => {
            try {
                // choose origin: if originIsCurrent and we have userCoords use that, else use params
                const originLat = originIsCurrent
                    ? userCoords?.lat ?? originLatParam
                    : originLatParam;
                const originLng = originIsCurrent
                    ? userCoords?.lng ?? originLngParam
                    : originLngParam;

                if (
                    originLat == null ||
                    originLng == null ||
                    destinationLat == null ||
                    destinationLng == null
                )
                    return;

                const res = await getRoute(
                    Number(originLat),
                    Number(originLng),
                    Number(destinationLat),
                    Number(destinationLng)
                );
                if (!res) return;

                const coordsRaw = res.coords ?? [];
                const coords = normalizeRouteCoords(coordsRaw);
                if (!mounted) return;

                // prefer route-provided distance/duration if present
                const parsedKm =
                    parseDistanceToKm(
                        res.distance ?? res.distance_text ?? distParam
                    ) ?? null;
                const parsedMin =
                    parseDurationToMinutes(
                        res.duration ?? res.duration_text ?? durParam
                    ) ?? null;

                setRouteCoords(coords);
                setDistanceKm(parsedKm);
                setDurationMin(parsedMin);
                setRouteOrigin(
                    res.origin ?? { lat: originLat, lng: originLng }
                );

                // fit map to route
                if (
                    coords.length > 0 &&
                    mapRef.current &&
                    typeof mapRef.current.fitToCoordinates === 'function'
                ) {
                    try {
                        mapRef.current.fitToCoordinates(coords, {
                            edgePadding: {
                                top: 80,
                                right: 80,
                                bottom: 220,
                                left: 80,
                            },
                            animated: true,
                        });
                    } catch (e) {
                        try {
                            mapRef.current.animateToRegion(
                                {
                                    latitude: originLat,
                                    longitude: originLng,
                                    latitudeDelta: 0.02,
                                    longitudeDelta: 0.02,
                                },
                                600
                            );
                        } catch {}
                    }
                }
            } catch (err) {
                console.error('Error fetching route:', err);
            }
        };

        // only fetch if we have origin/destination
        if (
            (originIsCurrent ? userCoords : originLatParam) != null &&
            destinationLat != null &&
            destinationLng != null &&
            (distanceKm == null ||
                durationMin == null ||
                routeCoords.length === 0)
        ) {
            fetchRoute();
        }

        return () => {
            mounted = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        originLatParam,
        originLngParam,
        destinationLat,
        destinationLng,
        userCoords,
        originIsCurrent,
    ]);

    // camera follow driver only when followDriver true
    useEffect(() => {
        if (!mapRef.current || !driverLocation || !followDriver) return;
        try {
            if (typeof mapRef.current.animateCamera === 'function') {
                mapRef.current.animateCamera(
                    {
                        center: {
                            latitude: driverLocation.latitude,
                            longitude: driverLocation.longitude,
                        },
                        zoom: 16,
                    },
                    { duration: 700 }
                );
            } else {
                mapRef.current.animateToRegion(
                    {
                        latitude: driverLocation.latitude,
                        longitude: driverLocation.longitude,
                        latitudeDelta: 0.01,
                        longitudeDelta: 0.01,
                    },
                    700
                );
            }
        } catch (e) {
            // ignore animation errors
        }
    }, [driverLocation, followDriver]);

    // start customer watcher (only if originIsCurrent true)
    const startCustomerWatcher = useCallback(
        async (userMeta = {}) => {
            if (watchRemRef.current) return;
            try {
                const { status } =
                    await Location.requestForegroundPermissionsAsync();
                if (status !== 'granted') {
                    Alert.alert(
                        'Izin lokasi dibutuhkan',
                        'Berikan izin lokasi agar driver dapat menemukan Anda.'
                    );
                    return;
                }

                let announcedProfile = false;
                const sub = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.High,
                        timeInterval: 2000,
                        distanceInterval: 2,
                    },
                    async (pos) => {
                        try {
                            const newCoords = {
                                lat: pos.coords.latitude,
                                lng: pos.coords.longitude,
                            };
                            // update local user marker so pin follows device
                            setUserCoords(newCoords);

                            // emit to server if ride exists
                            if (rideId) {
                                try {
                                    await emitCustomerLocation({
                                        rideId,
                                        id:
                                            userMeta.id ??
                                            user?.id ??
                                            'customer-app',
                                        coords: userCoords,
                                        user: userMeta.email
                                            ? {
                                                  id: userMeta.id,
                                                  email: userMeta.email,
                                              }
                                            : user
                                            ? { id: user.id, email: user.email }
                                            : undefined,
                                    });
                                } catch {}
                            }

                            if (!announcedProfile) {
                                announcedProfile = true;
                                try {
                                    await emitCustomerLocation({
                                        rideId,
                                        id:
                                            userMeta.id ??
                                            user?.id ??
                                            'customer-app',
                                        coords: newCoords,
                                        user: userMeta.email
                                            ? {
                                                  id: userMeta.id,
                                                  email: userMeta.email,
                                              }
                                            : user
                                            ? { id: user.id, email: user.email }
                                            : undefined,
                                    });
                                } catch {}
                            }
                        } catch (e) {
                            console.warn('watchPosition callback error', e);
                        }
                    }
                );

                watchRemRef.current = () => sub.remove();
            } catch (e) {
                console.warn('startCustomerWatcher error', e);
            }
        },
        [rideId, user]
    );

    const stopCustomerWatcher = useCallback(() => {
        try {
            if (watchRemRef.current) {
                watchRemRef.current();
                watchRemRef.current = null;
            }
        } catch (e) {
            console.warn('stopCustomerWatcher error', e);
        }
    }, []);

    // ensure socket connected helper
    async function ensureSocketConnected(timeoutMs = 5000) {
        try {
            if (!getSocket()) initSocket();
            await waitForConnect(timeoutMs);
            return true;
        } catch {
            return false;
        }
    }

    // onConfirm handler (user presses "Pesan")
    const handleConfirm = useCallback(
        async (fare) => {
            try {
                setSuppressOffline(false);

                // create or reuse rideId
                let newRideId = rideId;
                if (user) {
                    try {
                        const res = await createRide(
                            user.id,
                            originIsCurrent
                                ? userCoords?.lat ?? originLatParam
                                : originLatParam,
                            originIsCurrent
                                ? userCoords?.lng ?? originLngParam
                                : originLngParam,
                            destinationLat,
                            destinationLng,
                            rideId
                        );
                        if (res && typeof res === 'object' && res.rideId)
                            newRideId = res.rideId;
                        else if (typeof res === 'string') newRideId = res;
                    } catch (err) {
                        console.error(
                            'createRide error (ignored, fallback):',
                            err
                        );
                    }
                }

                if (!newRideId) newRideId = `ride_${Date.now()}`;
                setRideId(newRideId);

                // init/connect socket and join room
                const connected = await ensureSocketConnected(5000);
                try {
                    joinRide(newRideId);
                } catch (e) {
                    console.warn('joinRide fallback error', e);
                }

                // emit initial customer location (normalized) using current userCoords or origin params
                const id = user?.id || 'customer-app';
                try {
                    const coordsToSend =
                        originIsCurrent && userCoords
                            ? {
                                  lat: Number(userCoords.lat),
                                  lng: Number(userCoords.lng),
                              }
                            : {
                                  lat: Number(originLatParam ?? 0),
                                  lng: Number(originLngParam ?? 0),
                              };

                    if (
                        coordsToSend &&
                        Number.isFinite(coordsToSend.lat) &&
                        Number.isFinite(coordsToSend.lng)
                    ) {
                        await emitCustomerLocation({
                            rideId: newRideId,
                            id,
                            coords: coordsToSend,
                            user: user
                                ? { id: user.id, email: user.email }
                                : undefined,
                        });
                    }
                } catch (e) {
                    console.warn('emitCustomerLocation error', e);
                }

                // if originIsCurrent true, start watcher so location updates continue
                if (originIsCurrent) {
                    await startCustomerWatcher({
                        id: user?.id ?? 'customer-app',
                        email: user?.email ?? null,
                    });
                }

                // navigate to pencarian (ke halaman pencarian)
                page.push({
                    pathname: '/lokasi/pencarian',
                    params: {
                        originLat: originIsCurrent
                            ? userCoords?.lat ?? originLatParam
                            : originLatParam,
                        originLng: originIsCurrent
                            ? userCoords?.lng ?? originLngParam
                            : originLngParam,
                        destLat: destinationLat,
                        destLng: destinationLng,
                        distance: distanceKm,
                        duration: durationMin,
                        destPlaceId,
                        rideId: newRideId,
                        fare,
                        originIsCurrent: originIsCurrent ? 'true' : 'false',
                    },
                });
            } catch (err) {
                console.error('onConfirm error:', err);
            }
        },
        [
            rideId,
            user,
            originLatParam,
            originLngParam,
            destinationLat,
            destinationLng,
            distanceKm,
            durationMin,
            destPlaceId,
            page,
            userCoords,
            originIsCurrent,
            startCustomerWatcher,
        ]
    );

    // compute fare display whenever distance/duration update
    const fareEstimate = computeFare(distanceKm ?? 0, durationMin ?? 0, {
        baseFare: 2500,
        perKm: 2500,
        perMin: 200,
        minFare: 5000,
        roundTo: 100,
    });

    // cleanup on unmount
    useEffect(() => {
        return () => {
            stopCustomerWatcher();
            try {
                if (driverLocHandlerRef.current)
                    offLocationUpdate(driverLocHandlerRef.current);
            } catch {}
        };
    }, [stopCustomerWatcher]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0D1B2A' }}>
            <MapView
                ref={mapRef}
                style={{ flex: 1 }}
                initialRegion={{
                    latitude: originIsCurrent
                        ? userCoords?.lat ?? originLatParam ?? -6.2
                        : originLatParam ?? -6.2,
                    longitude: originIsCurrent
                        ? userCoords?.lng ?? originLngParam ?? 106.816666
                        : originLngParam ?? 106.816666,
                    latitudeDelta: 0.05,
                    longitudeDelta: 0.05,
                }}
                customMapStyle={darkMapStyle}
            >
                {/* user marker: static or realtime depending on originIsCurrent */}
                {userCoords && (
                    <Marker
                        coordinate={{
                            latitude: Number(userCoords.lat),
                            longitude: Number(userCoords.lng),
                        }}
                        title="Lokasi Anda"
                        image={require('../../assets/user.png')}
                    >
                    
                    </Marker>
                )}
                {destinationLat && destinationLng && (
                    <Marker
                        image={require('../../assets/tujuan.png')}
                        coordinate={{
                            latitude: routeDestination?.lat ?? destinationLat,
                            longitude: routeDestination?.lng ?? destinationLng,
                        }}
                    >
                    </Marker>
                )}

                {routeCoords.length > 0 && (
                    <Polyline
                        coordinates={routeCoords}
                        strokeColor="#3b82f6"
                        strokeWidth={4}
                    />
                )}

                {driverLocation && (
                    <Marker coordinate={driverLocation} title="Driver">
                        <View
                            style={{
                                backgroundColor: '#fff',
                                borderRadius: 20,
                                padding: 4,
                            }}
                        >
                            <PinCar height={20} width={20} />
                        </View>
                    </Marker>
                )}
            </MapView>

            <View
                style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
            >
                <BottomInfoCard
                    distance={distanceKm}
                    duration={durationMin}
                    fareEstimate={fareEstimate}
                    onConfirm={handleConfirm}
                />
            </View>
        </View>
    );
};

export default BiayaPerjalanan;
