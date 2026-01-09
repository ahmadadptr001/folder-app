import { Rating } from '@kolking/react-native-rating';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import 'react-native-url-polyfill/auto';
import BottomNavCard from '../../components/BottomNavCard';
import { getRoute } from '../../lib/routeMapbox';
import { getSuppressOffline } from '../../lib/suppressOffline';
import { darkMapStyle } from '../../styles/darkMapStyle';

// socket helpers
import { Textarea, TextareaInput } from '@/components/ui/textarea';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThumbsUp } from 'lucide-react-native';
import BottomChatCard from '../../components/BottomChatCard';
import { setDriverRating } from '../../lib/driverRating';
import {
  emitCustomerLocation,
  emitCustomerProfile,
  getSocket,
  initSocket,
  joinRide,
  offLocationUpdate,
  onLocationUpdate,
  safeEmit,
  safeEmitAck,
} from '../../lib/socket';


export default function Pencarian() {
  const [user, setUser] = useState(null);

  const router = useRouter();
  const [status, setStatus] = useState('arrived');
  const [notifAlert, setNotifAlert] = useState(false);
  const [stream, setStream] = useState(null);
  const [comment, setComment] = useState('');

  const {
    originLat,
    originLng,
    destLat,
    destLng,
    rideId,
    distance: distParam,
    duration: durParam,
    destination: destinationJson,
    fare: fareParam,
    originIsCurrent: originIsCurrentParam,
  } = useLocalSearchParams();

  const originIsCurrent =
    originIsCurrentParam === true || originIsCurrentParam === 'true';
  const isOfflineRef = useRef(false);

  // UI / flow state
  const [isRequestingDrivers, setIsRequestingDrivers] = useState(false);
  const [toDest, setToDest] = useState(false);
  const [routeToCustomer, setRouteToCustomer] = useState([]);
  const [routeToDestination, setRouteToDestination] = useState([]);

  // modal animasi
  const modalOpacity = useRef(new Animated.Value(0)).current;
  const modalScale = useRef(new Animated.Value(0.9)).current;
  const [rating, setRating] = useState(3);
  const [showModalChat, setShowModalChat] = useState(false);

  useEffect(() => {
    if (showCompletedModal) {
      Animated.parallel([
        Animated.timing(modalOpacity, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.spring(modalScale, {
          toValue: 1,
          friction: 8,
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(modalOpacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(modalScale, {
          toValue: 0.9,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [showCompletedModal]);

  // user / driver / drivers
  const [userCoords, setUserCoords] = useState(() => {
    if (
      originLat &&
      originLng &&
      isFinite(Number(originLat)) &&
      isFinite(Number(originLng))
    ) {
      return { lat: Number(originLat), lng: Number(originLng) };
    }
    return null;
  });

  const [destCoords, setDestCoords] = useState(() => {
    if (
      destLat &&
      destLng &&
      isFinite(Number(destLat)) &&
      isFinite(Number(destLng))
    ) {
      return { lat: Number(destLat), lng: Number(destLng) };
    }
    return null;
  });

  // parse destination param jika ada (bisa JSON string)
  const [destination, setDestination] = useState(null);

  useEffect(() => {
    if (!destinationJson) return;
    try {
      const parsed =
        typeof destinationJson === 'string'
          ? JSON.parse(destinationJson)
          : destinationJson;
      setDestination(parsed);
      if (parsed?.lat != null && parsed?.lng != null) {
        setDestCoords({ lat: Number(parsed.lat), lng: Number(parsed.lng) });
      }
    } catch {
      setDestination(null);
    }
  }, [destinationJson]);

  const [driver, setDriver] = useState(null);
  const [drivers, setDrivers] = useState([]);
  const [showSearching, setShowSearching] = useState(true);
  const [showUserMarker, setShowUserMarker] = useState(true);

  // modal selesai + nominal tunai
  const [showCompletedModal, setShowCompletedModal] = useState(false);
  const [fareAmount, setFareAmount] = useState(
    fareParam != null && fareParam !== '' ? Number(fareParam) : null
  );

  // distance/duration: prefer params kalau ada (expect numeric km/min)
  const [distance, setDistance] = useState(
    distParam != null && distParam !== '' ? Number(distParam) : null
  );
  const [duration, setDuration] = useState(
    durParam != null && durParam !== '' ? Number(durParam) : null
  );

  // refs
  const mapRef = useRef(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const trackingStopRef = useRef(null); // single customer watcher remover
  const driversRef = useRef([]);
  const bookingRef = useRef(false);
  const locUnsubRef = useRef(null); 
  const [driverID, setDriverID] = useState(null)
  const driver_id = useRef(null);

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: 1.2,
          duration: 800,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [scaleAnim]);

  // helpers
  function toLatLng(arr) {
    if (!Array.isArray(arr)) return [];
    return arr
      .map((p) => {
        const latitude = Number(p.latitude ?? p.lat);
        const longitude = Number(p.longitude ?? p.lng);
        return isFinite(latitude) && isFinite(longitude)
          ? { latitude, longitude }
          : null;
      })
      .filter(Boolean);
  }

  function haversineKm(lat1, lon1, lat2, lon2) {
    const toRad = (v) => (v * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  function isValidCoords(c) {
    if (!c) return false;
    const lat = Number(c.lat);
    const lng = Number(c.lng);
    if (!isFinite(lat) || !isFinite(lng)) return false;
    return true;
  }

  // normalisasi coords untuk emit
  function normalizeCoordsForEmit(c) {
    if (!c) return null;
    const lat = Number(c.lat ?? c.latitude ?? c.latitud ?? NaN);
    const lng = Number(c.lng ?? c.longitude ?? c.long ?? NaN);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    return { lat, lng };
  }

  // Normalisasi payload profil, tanpa bocor user_metadata penuh
  function buildCustomerProfilePayload(fare) {
    return {
      id: user?.id ?? user?.id ?? 'customer-app',
      profile: {
        name:
          user?.fullname ??
          user?.name ??
          user?.email ??
          'Pengguna',
        phone: user?.phone ?? null,
        avatar: user?.img ?? null,
      },
      fare: fare ?? null,
      user: {
        id: user?.id ?? user?.id ?? null,
        email: user?.email ?? null,
      },
    };
  }

  // Emit initial customer location once (based on userCoords which may come from params)
  async function emitInitialCustomerLocation() {
    try {
      const coords = normalizeCoordsForEmit(userCoords);
      if (!coords) return;

      const payload = {
        rideId: rideId ?? null,
        id: user?.id ?? 'customer-app',
        role: 'customer',
        coords: coords,
        user: { id: user?.id ?? null, email: user?.email ?? null },
        profile: {
          name:
            user?.fullname ??
            user?.name ??
            user?.email ??
            'Pengguna',
          phone: user?.phone ?? null,
          avatar: user?.img ?? null,
        },
        fare: fareAmount ?? null,
        user: {
          id: user?.id ?? user?.id ?? null,
          email: user?.email ?? null,
        },
      };
      // console.log('emitInitialCustomerLocation ->', payload);
      if (isOfflineRef.current) return;
      await emitCustomerLocation(payload);
    } catch (e) {
      console.warn('emitInitialCustomerLocation error', e);
    }
  }

  // compute route helper: hanya compute kalau distance/duration belum ada
  async function computeRouteIfNeeded(force = false) {
    if (!force && distance != null && duration != null) return null;

    if (
      !originLat ||
      !originLng ||
      !destLat ||
      !destLng ||
      !isFinite(Number(originLat)) ||
      !isFinite(Number(originLng)) ||
      !isFinite(Number(destLat)) ||
      !isFinite(Number(destLng))
    ) {
      return null;
    }

    try {
      const res = await getRoute(
        Number(originLat),
        Number(originLng),
        Number(destLat),
        Number(destLng)
      );
      if (!res) return null;

      const coords = res.coords ?? [];
      const d = res.distance ?? null;
      const du = res.duration ?? null;
      const origin = res.origin ?? null;

      if (coords.length > 0 && mapRef.current) {
        try {
          mapRef.current.fitToCoordinates(userCoords, {
            edgePadding: { top: 50, right: 50, bottom: 50, left: 50 },
            animated: true,
          });
        } catch {}
      }

      setDistance(d);
      setDuration(du);
      return { coords, distance: d, duration: du, origin };
    } catch (err) {
      console.error('computeRouteIfNeeded error', err);
      return null;
    }
  }

  const startSearch = async () => {
    bookingRef.current = false;
    setDriver(null);
    setShowSearching(true);
    setShowUserMarker(true);

    try {
      const payload = buildCustomerProfilePayload(fareAmount);
      // console.log('emitCustomerProfile ->', payload);
      await emitCustomerProfile(payload).catch(() => {});
    } catch (e) {
      console.warn('emitCustomerProfile startSearch error', e);
    }

    try {
      await safeEmit('drivers:request', {});
    } catch {}
  };

  const stopSearch = () => {
    setShowSearching(false);
  };

  useEffect(() => {
    (async() => {
      const data = JSON.parse(await AsyncStorage.getItem('user'));
      const dataStream = JSON.parse(await AsyncStorage.getItem('stream'));
      
      const user_ = data ? data : data;
      setUser(user_)
      setStream(dataStream)
    })()
  }, [])
  // helper: single watcher untuk customer (hindari duplikasi)
  async function startCustomerWatcher() {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        // jika user menolak, beri tahu dan jangan crash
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
          const newCoords = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };

          const shouldUseStateCoords = Boolean(originIsCurrent);
          const coordsToEmit = shouldUseStateCoords
            ? normalizeCoordsForEmit(newCoords) // real-time
            : normalizeCoordsForEmit(userCoords); // default

          // console.log('shouldusestatecoords : ', shouldUseStateCoords);
          setUserCoords(coordsToEmit);

          // jika berada dalam ride, kirim lokasi customer ke server
          if (rideId) {
            try {
              const payload = {
                rideId,
                id: user?.id ?? 'customer-app',
                role: 'customer', // <-- ensure role is sent
                coords: coordsToEmit,
                user: { id: user?.id ?? null, email: user?.email ?? null },
                profile: {
                  name:
                    user?.fullname ??
                    user?.name ??
                    user?.email ??
                    'Pengguna',
                  phone: user?.phone ?? null,
                  avatar: user?.img ?? null,
                },
                fare: fareAmount,
              };
              if (isOfflineRef.current) return;
              emitCustomerLocation(payload);
            } catch {}
            // umumkan profil sekali di awal watcher
            if (!announcedProfile) {
              announcedProfile = true;
              try {
                const payload = buildCustomerProfilePayload(fareAmount);
                // console.log('emitCustomerProfile (watcher) ->', payload);
                await emitCustomerProfile(payload).catch(() => {});
              } catch {}
            }
          }
        }
      );
      trackingStopRef.current = () => sub.remove();
    } catch (e) {
      console.warn('startCustomerWatcher error', e);
    }
  }

  useEffect(() => {
    // Debounce untuk menghindari emit berlebihan (opsional, tapi direkomendasikan)
    const timeoutId = setTimeout(async () => {
      try {
        // Pastikan user ada dan socket siap
        if (!user || !user.id) return;

        const payload = buildCustomerProfilePayload(fareAmount);
        // console.log('Real-time emitCustomerProfile ->', payload); // Log untuk debug

        // Emit profil via socket
        await emitCustomerProfile(payload).catch((e) => {
          console.warn('Real-time emitCustomerProfile error', e);
        });
      } catch (e) {
        console.warn('Real-time profile emit error', e);
      }
    }, 500); // Delay 500ms untuk debouncing (sesuaikan jika perlu)

    return () => clearTimeout(timeoutId); // Cleanup timeout
  }, [user, fareAmount, routeToCustomer, routeToDestination]);

  // helper: mark customer offline and cleanup local watchers (idempotent)
  const markCustomerOffline = async () => {
    try {
      isOfflineRef.current = true;
      bookingRef.current = false;
      setShowSearching(false);
      setDriver(null);

      // stop tracking dulu
      if (trackingStopRef.current) {
        trackingStopRef.current();
        trackingStopRef.current = null;
      }

      const socket = getSocket();
      
      if (!socket?.connected) return;

      await safeEmitAck(
        'customer:offline',
        { userId: user?.id },
        2000
      ).catch(() => {});
      socket.disconnect();
    } catch (e) {
      console.warn('markCustomerOffline error', e);
    }
  };


  // fungsi untuk merubah rating
  const handleChangeRating = useCallback((value) => {
    setRating(Math.round((rating + value) * 5) / 10);
  });
  // NEW: cancel search and mark user offline (ack dulu)
  const handleCancelSearch = async () => {
      try {
      await markCustomerOffline();
    } catch (e) {
      console.warn('handleCancelSearch mark offline error', e);
    }
    router.replace('/beranda_user/beranda');
  };

  // socket setup + listeners
  useEffect(() => {
    let socket = null;

    const setup = async () => {
      try {
        if (isOfflineRef.current) return;
        initSocket();
        socket = getSocket();
        if (!socket) return;

        if (!socket.connected) {
          await new Promise((res) => socket.once('connect', res));
        }

        // pastikan route info tersedia kalau belum ada
        await computeRouteIfNeeded(false);

        try {
          await safeEmit('drivers:request', {});
        } catch {}

        if (rideId) {
          joinRide(rideId);
        } else {
          await startSearch();
        }

        // Emit initial customer location once (based on origin param or existing userCoords)
        try {
          await emitInitialCustomerLocation();
        } catch (e) {
          console.warn('emitInitialCustomerLocation setup error', e);
        }

        // driver list handler
        const onDriverList = (list) => {
          const arr = Array.isArray(list) ? list : [];
          driversRef.current = arr;
          if (getSuppressOffline()) return;
          setDrivers(arr);
        };

        // ride:status (generic)
        const onRideStatus = ({
          status,
          driverId,
          driver,
          rideId: payloadRideId,
          destination,
          fare,
        }) => {
          // booked
          if (status === 'booked') {
            const d =
              driver ||
              driversRef.current.find((x) => x.id === driverId) ||
              null;
            if (d) {
              if (destination) d.destination = destination;
              setDriver(d);
              setDriverID(d?.car_information?.id)
              driver_id.current = d?.car_information?.id
              stopSearch();
              setShowUserMarker(true);
              bookingRef.current = true;
            }
            return;
          }

          // canceled
          if (status === 'canceled') {
            setDriver(null);
            setToDest(false);
            setRouteToCustomer([]);
            setRouteToDestination([]);
            if (getSuppressOffline()) {
              bookingRef.current = false;
              return;
            }
            setShowSearching(true);
            setShowUserMarker(true);
            bookingRef.current = false;
            startSearch();
            return;
          }

          // arrived / sudah_sampai
          if (status === 'arrived' || status === 'sudah_sampai') {
            setShowUserMarker(false);
            const d =
              driver ||
              driversRef.current.find((x) => x.id === driverId) ||
              null;
            if (d) setDriver(d);
            stopSearch();
            return;
          }

          // ongoing/arrived -> aktifkan rute ke tujuan
          if (status === 'ongoing') {
            if (destination) {
              setDriver((prev) => (prev ? { ...prev, destination } : prev));
              if (destination?.lat != null && destination?.lng != null) {
                setDestCoords({
                  lat: Number(destination.lat),
                  lng: Number(destination.lng),
                });
              }
            }
            setToDest(true);
            return;
          }

          // completed -> tampilkan modal pembayaran AND mark customer offline
          if (status === 'completed') {
            if (fare != null) {
              setFareAmount(Number(fare));
            }
            // setShowCompletedModal(true);
            if (!driver_id?.current) return;
            const dataSend = {
              driverID : driver_id?.current,
              fareAmount,
              duration: durParam,
              distance: distParam,
            }
            
            try {
              markCustomerOffline();
            } catch (e) {
              console.warn(
                'onRideStatus completed markCustomerOffline error',
                e
              );
            }

            router.replace({
              pathname: '/lokasi/feedback',
              params: {data: JSON.stringify(dataSend)}
            })
            
            return;
          }
        };

        // ride:ongoing (eksplisit)
        const onRideOngoing = (payload) => {
          try {
            const { rideId: rId, destination, driverId: dId } = payload || {};
            if (!rId) return;
            if (rideId && String(rId) !== String(rideId)) return;

            if (destination) {
              setDriver((prev) => {
                if (!prev) return prev;
                return { ...prev, destination };
              });
              if (destination?.lat != null && destination?.lng != null) {
                setDestCoords({
                  lat: Number(destination.lat),
                  lng: Number(destination.lng),
                });
              }
            }
            setToDest(true);
          } catch (e) {
            console.warn('onRideOngoing handler error', e);
          }
        };

        // ride:complete (eksplisit, termasuk fare dari driver/server)
        const onRideComplete = (payload) => {
          try {
            if (!payload) return;
            if (rideId && String(payload.rideId) !== String(rideId)) return;

            if (payload.fare != null) {
              setFareAmount(Number(payload.fare));
            }
            // setShowCompletedModal(true);

            try {
              markCustomerOffline();
            } catch (e) {
              console.warn('onRideComplete markCustomerOffline error', e);
            }
          } catch (e) {
            console.warn('onRideComplete handler error', e);
          }
        };

        // idempotent: off sebelum on
        try {
          socket.off('driver:list', onDriverList);
          socket.off('ride:status', onRideStatus);
          socket.off('ride:ongoing', onRideOngoing);
          socket.off('ride:complete', onRideComplete);
        } catch {}
        socket.on('driver:list', onDriverList);
        socket.on('ride:status', onRideStatus);
        socket.on('ride:ongoing', onRideOngoing);
        socket.on('ride:complete', onRideComplete);

        // location updates (driver/customer) — kita hanya perlu driver di layar pencarian
        const handleLocation = ({ role, id, coords }) => {
          if (role === 'driver' && coords?.lat && coords?.lng) {
            setDriver((prev) => ({
              ...(prev || { id }),
              id: prev?.id || id,
              status: prev?.status || 'booked',
              coords: { lat: Number(coords.lat), lng: Number(coords.lng) },
            }));
          }
        };
        // simpan unsub bila helper mengembalikan
        const locUnsub = onLocationUpdate(handleLocation);
        locUnsubRef.current = locUnsub;

        // start single customer watcher only if originIsCurrent true
        if (originIsCurrent) {
          await startCustomerWatcher();
        }

        // cleanup
        return () => {
          try {
            socket.off('driver:list', onDriverList);
            socket.off('ride:status', onRideStatus);
            socket.off('ride:ongoing', onRideOngoing);
            socket.off('ride:complete', onRideComplete);
          } catch {}
          try {
            if (typeof locUnsubRef.current === 'function') {
              locUnsubRef.current();
              locUnsubRef.current = null;
            } else {
              offLocationUpdate(handleLocation);
            }
          } catch {}
          if (trackingStopRef.current) {
            try {
              trackingStopRef.current();
            } catch {}
            trackingStopRef.current = null;
          }
        };
      } catch (e) {
        console.warn('setup error', e);
      }
    };

    let cleanupFn;
    (async () => {
      cleanupFn = await setup();
    })();

    return () => {
      if (typeof cleanupFn === 'function') cleanupFn();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rideId, fareAmount, originIsCurrent]);

  // keep driversRef in sync
  useEffect(() => {
    driversRef.current = drivers;
  }, [drivers]);

  // auto-book driver terdekat
  useEffect(() => {
    try {
      if (getSuppressOffline()) return;
      if (!showSearching) return;
      if (!driversRef.current.length) return;
      if (!userCoords || !isFinite(userCoords.lat) || !isFinite(userCoords.lng))
        return;

      const candidates = driversRef.current.filter(
        (d) => d && d.status === 'online' && isValidCoords(d.coords)
      );
      if (!candidates.length) return;

      const nearest = candidates
        .map((d) => ({
          d,
          distKm: haversineKm(
            userCoords.lat,
            userCoords.lng,
            Number(d.coords.lat),
            Number(d.coords.lng)
          ),
        }))
        .sort((a, b) => a.distKm - b.distKm)[0];

      if (!nearest) return;

      const MAX_KM = 10;
      if (nearest.distKm <= MAX_KM) {
        if (bookingRef.current) return;
        bookingRef.current = true;

        const tryBook = async () => {
          const socket = getSocket();
          const currentDriver = driversRef.current.find(
            (x) => x.id === nearest.d.id
          );
          if (
            !socket ||
            !socket.connected ||
            !currentDriver ||
            currentDriver.status !== 'online'
          ) {
            bookingRef.current = false;
            return;
          }

          let bookingRideId = rideId;
          if (!bookingRideId) bookingRideId = `ride_${Date.now()}`;

          const payload = {
            rideId: bookingRideId,
            customerId: user?.id ?? 'customer-app',
            preferredDriverId: nearest.d.id,
            destination: destCoords
              ? { lat: destCoords.lat, lng: destCoords.lng }
              : null,
            fare: fareAmount ?? null,
          };

          try {
            const ack = await safeEmitAck('ride:book', payload, 7000).catch(
              () => null
            );
            if (!ack || !ack.ok) {
              bookingRef.current = false;
            } else {
              setShowSearching(false);
              bookingRef.current = true;
            }
          } catch {
            bookingRef.current = false;
          }

          setTimeout(() => {
            if (!bookingRef.current) bookingRef.current = false;
          }, 7000);
        };

        setTimeout(tryBook, 500);
      }
    } catch {
      bookingRef.current = false;
    }
  }, [drivers, showSearching, userCoords, rideId, fareAmount]);

  // route driver -> customer (debounce)
  useEffect(() => {
    let mounted = true;
    let t = null;

    const compute = async () => {
      try {
        const dLat = driver?.coords?.lat;
        const dLng = driver?.coords?.lng;
        if (!dLat || !dLng || !userCoords) {
          if (mounted) setRouteToCustomer([]);
          return;
        }

        const res = await getRoute(
          Number(dLat),
          Number(dLng),
          Number(userCoords.lat),
          Number(userCoords.lng)
        );

        const coords = toLatLng(res.coords || []);
        if (mounted) setRouteToCustomer(coords);
      } catch (e) {
        if (mounted) setRouteToCustomer([]);
        console.warn('getRoute driver->customer error', e);
      }
    };

    t = setTimeout(compute, 300);
    return () => {
      mounted = false;
      if (t) clearTimeout(t);
    };
  }, [driver?.coords?.lat, driver?.coords?.lng, userCoords]);

  // route driver -> destination (debounce)
  useEffect(() => {
    let mounted = true;
    let t = null;

    const compute = async () => {
      try {
        const dLat = driver?.coords?.lat;
        const dLng = driver?.coords?.lng;
        const dest = destCoords;
        if (!dLat || !dLng || !dest) {
          if (mounted) setRouteToDestination([]);
          return;
        }

        const res = await getRoute(
          Number(dLat),
          Number(dLng),
          Number(dest.lat),
          Number(dest.lng)
        );

        const coords = toLatLng(res.coords || []);
        if (mounted) setRouteToDestination(coords);
      } catch (e) {
        if (mounted) setRouteToDestination([]);
        console.warn('getRoute driver->destination error', e);
      }
    };

    t = setTimeout(compute, 300);
    return () => {
      mounted = false;
      if (t) clearTimeout(t);
    };
  }, [driver?.coords?.lat, driver?.coords?.lng, destCoords]);

  const handleCancelSuccess = async () => {
    setDriver(null);
    bookingRef.current = false;
    startSearch();
    try {
      await safeEmit('drivers:request', {});
    } catch {}
    router.replace('/beranda_user/beranda');
  };

  // cleanup on unmount: stop watcher and off location updates
  useEffect(() => {
    return () => {
      try {
        if (trackingStopRef.current) {
          trackingStopRef.current();
          trackingStopRef.current = null;
        }
      } catch {}
      try {
        if (typeof locUnsubRef.current === 'function') {
          locUnsubRef.current();
          locUnsubRef.current = null;
        }
      } catch {}
    };
  }, []);

  const handleReturned = async () => {
      try {
        await markCustomerOffline();
      } catch (e) {
        console.warn('modal OK markCustomerOffline error', e);
      }

      const result = await setDriverRating(driverID, rating);
      console.log('Rating final tersimpan:', rating);
      setShowCompletedModal(false);
      router.replace('/beranda_user/beranda');
  }
  return (
    <View style={{ flex: 1, backgroundColor: '#0D1B2A' }}>
      <MapView
        ref={mapRef}
        style={{ flex: 1 }}
        initialRegion={{
          latitude:
            userCoords?.lat ??
            (isFinite(Number(originLat)) ? Number(originLat) : -4.0453938),
          longitude:
            userCoords?.lng ??
            (isFinite(Number(originLng)) ? Number(originLng) : 122.492119),
          latitudeDelta: 0.005,
          longitudeDelta: 0.005,
        }}
        customMapStyle={darkMapStyle}
      >
        {showUserMarker && userCoords && !toDest && (
          <Marker
            // anchor={{ x: 0.5, y: 1 }}
            coordinate={{ latitude: userCoords.lat, longitude: userCoords.lng }}
            image={require('../../assets/user.png')}
          >
            {/* <PinPeople height={50} width={50} /> */}
          </Marker>
        )}

        {driver?.coords?.lat && driver?.coords?.lng && (
          <Marker
            coordinate={{
              latitude: Number(driver.coords.lat),
              longitude: Number(driver.coords.lng),
            }}
            image={require('../../assets/mobil.png')}
          >
            {/* <PinCar height={50} width={50} color="#22c55e" /> */}
          </Marker>
        )}

        {destCoords && toDest && (
          <Marker
          image={require('../../assets/tujuan.png')}
            coordinate={{ latitude: destCoords.lat, longitude: destCoords.lng }}
          />
        )}

        {/* driver -> customer */}
        {routeToCustomer && routeToCustomer.length > 0 && !toDest && (
          <Polyline
            coordinates={routeToCustomer}
            strokeColor="#3b82f6"
            strokeWidth={5}
            zIndex={2}
          />
        )}

        {/* driver -> destination (only when toDest true) */}
        {toDest && routeToDestination && routeToDestination.length > 0 && (
          <Polyline
            coordinates={routeToDestination}
            strokeColor="#10b981"
            strokeWidth={4}
            lineDashPattern={[8, 6]}
            zIndex={1}
          />
        )}
      </MapView>

      {/* Searching overlay ketika belum ada driver */}
      {showSearching && !driver && (
        <View
          style={{
            position: 'absolute',
            left: 16,
            right: 16,
            bottom: 40,
            alignItems: 'center',
          }}
        >
          <View
            className="bg-card"
            style={{
              borderRadius: 16,
              paddingVertical: 18,
              paddingHorizontal: 20,
              alignItems: 'center',
              width: '100%',
            }}
          >
            <Text
              style={{
                fontSize: 18,
                fontWeight: '600',
                marginBottom: 6,
              }}
            >
              Sedang mencari pengemudi…
            </Text>
            <Text
              className="text-gray-500"
              style={{
                fontSize: 13,
                textAlign: 'center',
                marginBottom: 12,
              }}
            >
              Kami akan terus mencari sampai pengemudi ditemukan.
            </Text>

            <TouchableOpacity
              onPress={handleCancelSearch}
              disabled={isRequestingDrivers}
              style={{
                backgroundColor: '#ef4444',
                paddingVertical: 10,
                paddingHorizontal: 18,
                borderRadius: 10,
                opacity: isRequestingDrivers ? 0.9 : 1,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {isRequestingDrivers ? (
                  <ActivityIndicator
                    size="small"
                    color="#fff"
                    style={{ marginRight: 8 }}
                  />
                ) : null}
                <Text style={{ color: '#fff', fontWeight: '600' }}>
                  Batalkan
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Bottom nav: tampil jika driver ada */}
      {!showSearching && driver && stream &&  (
        <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}>
          <BottomNavCard
            driver={{
              nearest: driver?.car_information || null,
              dataDriver: driver?.car_information
                ? [driver.car_information]
                : [],
            }}
            userId={user?.id}
            distance={distParam}
            duration={durParam}
            rideId={rideId}
            todest={toDest}
            stream={stream}
            notifAlert={notifAlert}
            setShowModalChat={setShowModalChat}
            onCancelSuccess={handleCancelSuccess}
          />
          
        </View>
      )}

      {!showSearching && driver && (
          
        <View className='z-40 absolute right-0 left-0 bottom-0 w-full' style={{display: showModalChat ? "flex" : 'none'}}>
            <BottomChatCard 
            userId={user?.id} 
            rideId={rideId} 
            setShowModal={setShowModalChat} 
            showMOdal={showModalChat} 
            setNotifAlert={setNotifAlert} 
            driver={driver}/>
        </View>
      )}

      {showCompletedModal && (
        <Modal transparent visible={showCompletedModal} animationType="fade">
          <View className="flex-1 bg-black/50 items-center justify-center">
            <View className="bg-background rounded-2xl p-6 w-80 items-center">
              <Text className="text-foreground text-xl font-bold mb-2">
                Perjalanan Selesai
              </Text>
              <Text className="text-gray-500 text-center mb-4">
                Silakan lakukan pembayaran tunai kepada driver
              </Text>
              <Text className="text-primary text-2xl font-extrabold mb-6">
                Rp {Number(fareAmount ?? 0).toLocaleString('id-ID')}
              </Text>

              {/* Rating input */}
              <View className="mb-10">
                <Text className='text-xl mb-3 font-bold text-center'>Beri Rating Pengemudi <ThumbsUp color={"blue"} /> </Text>
                <Rating
                  size={30}
                  rating={rating}
                  onChange={handleChangeRating}
                />
              </View>

              <View className='px-3 w-full'>
                <Text>Ulasan : </Text>
                <Textarea
                  size="md"
                  isReadOnly={false}
                  isInvalid={false}
                  isDisabled={false}
                  className="w-full"
                >
                  <TextareaInput
                    autoFocus={true}
                    value={comment}
                    onChangeText={setComment}
                    placeholder="Tulis ulasan Anda disini..." />
                </Textarea>
              </View>

              <TouchableOpacity
                onPress={handleReturned}
                className="flex-row items-center w-full bg-primary px-6 py-3 rounded-full mt-6"
              >
                <Text className="text-white font-bold w-full text-center text-lg">
                  OK
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const modalStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 520,
    backgroundColor: '#0f1724',
    borderRadius: 16,
    padding: 20,
    elevation: 12,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#0b1220',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  title: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
  },
  body: {
    marginTop: 6,
  },
  bigText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '900',
    marginBottom: 8,
  },
  subText: {
    color: '#cbd5e1',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  fareText: {
    color: '#ffd166',
    fontWeight: '900',
  },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 12,
  },
  smallLabel: {
    color: '#94a3b8',
    fontSize: 12,
  },
  smallValue: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  infoBox: {
    marginTop: 6,
    backgroundColor: '#071025',
    padding: 12,
    borderRadius: 10,
  },
  infoTitle: {
    color: '#93c5fd',
    fontWeight: '800',
    marginBottom: 6,
  },
  infoText: {
    color: '#cbd5e1',
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    marginTop: 16,
    alignItems: 'center',
  },
  okButton: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    paddingHorizontal: 22,
    borderRadius: 12,
    width: '100%',
    alignItems: 'center',
  },
  okText: {
    color: '#fff',
    fontWeight: '800',
    fontSize: 16,
  },
});
