// app/beranda.jsx
import iconPinMap from '@/assets/icon-maps.png';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import {
  ActivityIndicator,
  AppState,
  Image,
  InteractionManager,
  Pressable,
  ScrollView,
  Text,
  View
} from 'react-native';

import FeaturesGrid from '../../components/FeaturesGrid';
import HeaderHome from '../../components/HeaderHome';
import appFeatures from '../../data/feature';
import { cekStatusGPS } from '../../services/cekStatusGps';

// socket helpers (lib/socket.js)
import {
  initSocket,
  onDriverList,
  requestDriverCounts,
  waitForConnect,
} from '../../lib/socket';

import {
  CopilotStep,
  useCopilot,
  walkthroughable,
} from 'react-native-copilot';

const WalkView = walkthroughable(View);

function safeLog(tag, e) {
  try {
    console.warn(`[${tag}]`, e?.message ?? e);
    if (e?.stack) console.warn(e.stack);
  } catch {}
}

export default function Beranda() {
  const page = useRouter();
  const scrollRef = useRef(null);

  const [pos, setPos] = useState([0, 0]); // [lat, lon]
  const [isLoading, setIsLoading] = useState(false);
  const [isPosReady, setIsPosReady] = useState(false);
  const [anchorY, setAnchorY] = useState(0);
  const [driverCount, setDriverCount] = useState(0);
  const [gpsInfo, setGpsInfo] = useState(null); // { permission, servicesEnabled, accuracy, timestamp }
  const [showTip, setSwowTip] = useState(true);

  // socket / realtime refs & state
  const socketInitializedRef = useRef(false);
  const driverUpdateTimerRef = useRef(null);
  const lastDriverCountRef = useRef(null);
  const connectionStateRef = useRef({ connected: false });
  const [socketConnected, setSocketConnected] = useState(false);

  const watcherRef = useRef(null);
  const pollingRef = useRef(null);
  const mountedRef = useRef(true);

  const { start, copilotEvents } = useCopilot();
  const startedRef = useRef(false);

  useEffect(() => {
    InteractionManager.runAfterInteractions(() => {
    const t = setTimeout(() => {
        start();
      }, 500); 

      return () => clearTimeout(t);
    });
    const sub = copilotEvents.on('stepChange', (step) => {
    });

    return () => sub?.remove();
  }, []);

  /* ---------------------------
    Location watcher & polling
     --------------------------- */
  const startWatcher = async () => {
    try {
      if (watcherRef.current) return;

      const perm = await Location.getForegroundPermissionsAsync();
      const services = await Location.hasServicesEnabledAsync();
      const permission = perm?.status ?? 'undetermined';

      setGpsInfo((prev) => ({
        ...(prev || {}),
        permission,
        servicesEnabled: services,
      }));

      if (permission !== 'granted' || !services) {
        setIsPosReady(false);
        return;
      }

      try {
        const last = await Location.getLastKnownPositionAsync();
        if (last?.coords && mountedRef.current) {
          setPos([last.coords.latitude, last.coords.longitude]);
          setIsPosReady(true);
          setGpsInfo((p) => ({
            ...(p || {}),
            lat: last.coords.latitude,
            lon: last.coords.longitude,
            accuracy: last.coords.accuracy ?? null,
            timestamp: last.timestamp ?? Date.now(),
          }));
        }
      } catch {}

      watcherRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Highest,
          distanceInterval: 2,
          timeInterval: 1000,
        },
        (location) => {
          if (!mountedRef.current || !location?.coords) return;
          const { latitude, longitude, accuracy } = location.coords;
          setPos([latitude, longitude]);
          setIsPosReady(true);
          setGpsInfo((p) => ({
            ...(p || {}),
            lat: latitude,
            lon: longitude,
            accuracy: accuracy ?? p?.accuracy,
            timestamp: location.timestamp ?? Date.now(),
            permission,
            servicesEnabled: services,
          }));
        }
      );
    } catch (e) {
      safeLog('startWatcher', e);
      setIsPosReady(false);
    }
  };

  const stopWatcher = async () => {
    try {
      if (watcherRef.current) {
        try {
          watcherRef.current.remove();
        } catch {
          try {
            watcherRef.current.removeSubscription?.();
          } catch {}
        }
        watcherRef.current = null;
      }
    } catch (e) {
      safeLog('stopWatcher', e);
    } finally {
      setIsPosReady(false);
    }
  };

  const startPollingServices = () => {
    if (pollingRef.current) return;
    pollingRef.current = setInterval(async () => {
      try {
        const services = await Location.hasServicesEnabledAsync();
        const perm = await Location.getForegroundPermissionsAsync();
        const permission = perm?.status ?? 'undetermined';

        setGpsInfo((prev) => ({
          ...(prev || {}),
          permission,
          servicesEnabled: services,
        }));

        if (permission !== 'granted' || !services) {
          await stopWatcher();
        } else {
          if (!watcherRef.current) {
            await startWatcher();
          }
        }
      } catch (e) {
        safeLog('polling', e);
      }
    }, 1500);
  };

  const stopPollingServices = () => {
    try {
      if (pollingRef.current) {
        clearInterval(pollingRef.current);
        pollingRef.current = null;
      }
    } catch (e) {
      safeLog('stopPolling', e);
    }
  };

  /* ---------------------------
     Init location + polling on mount
     --------------------------- */
  useEffect(() => {
    mountedRef.current = true;

    (async () => {
      try {
        const status = await cekStatusGPS();
        setGpsInfo(status || null);
        if (status && status.enabled && status.permission === 'granted') {
          if (status.lat && status.lon) {
            setPos([status.lat, status.lon]);
            setIsPosReady(true);
          }
          await startWatcher();
        } else {
          setIsPosReady(false);
        }
      } catch (e) {
        safeLog('init', e);
      } finally {
        startPollingServices();
      }
    })();

    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        (async () => {
          try {
            const status = await cekStatusGPS();
            setGpsInfo(status || null);
            if (status && status.enabled && status.permission === 'granted') {
              if (status.lat && status.lon) {
                setPos([status.lat, status.lon]);
                setIsPosReady(true);
              }
              if (!watcherRef.current) await startWatcher();
            } else {
              await stopWatcher();
            }
          } catch (e) {
            safeLog('appstate-check', e);
          }
        })();
      }
    });

    return () => {
      mountedRef.current = false;
      try {
        appSub.remove();
      } catch {}
      stopPollingServices();
      stopWatcher();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------------------------
     Navigation handlers
     --------------------------- */
  const handleCariPress = async () => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      const status = await cekStatusGPS();
      setGpsInfo(status || null);
      if (status && status.enabled && status.lat && status.lon) {
        setPos([status.lat, status.lon]);
        setIsPosReady(true);
      }
      page.push('/lokasi/cari');
    } catch (e) {
      safeLog('navigate', e);
    } finally {
      setTimeout(() => setIsLoading(false), 600);
    }
  };

  useEffect(() => {
    let mounted = true;

    // init socket once
    try {
      if (!socketInitializedRef.current) {
        initSocket(); // uses defaults from lib/socket.js
        socketInitializedRef.current = true;
      }
    } catch (e) {
      safeLog('socket-init', e);
    }

    // safe apply driver count (throttle by checking last value)
    const applyDriverCount = (count) => {
      if (!mounted) return;
      if (typeof count !== 'number') return;
      if (lastDriverCountRef.current !== count) {
        lastDriverCountRef.current = count;
        setDriverCount(count);
      }
    };

    // subscribe to driver:list events
    const offDriverList = onDriverList((payload) => {
      try {
        if (!payload) return;
        if (Array.isArray(payload)) {
          applyDriverCount(payload.length);
        } else if (typeof payload === 'object') {
          if (typeof payload.drivers === 'number')
            applyDriverCount(payload.drivers);
          else if (typeof payload.count === 'number')
            applyDriverCount(payload.count);
        } else if (typeof payload === 'number') {
          applyDriverCount(payload);
        }
      } catch (e) {
        safeLog('driver-list-cb', e);
      }
    });

    // initial request via ack (debug:counts)
    (async () => {
      try {
        await waitForConnect(3000).catch(() => {});
        const resp = await requestDriverCounts(4000).catch(() => null);
        if (resp) {
          if (typeof resp.drivers === 'number') applyDriverCount(resp.drivers);
          else if (typeof resp.count === 'number') applyDriverCount(resp.count);
          else if (Array.isArray(resp)) applyDriverCount(resp.length);
        }
      } catch (e) {
        safeLog('requestDriverCounts', e);
      }
    })();

    // fallback polling if socket not connected
    const startFallbackPolling = () => {
      if (driverUpdateTimerRef.current) return;
      const fetchCounts = async () => {
        try {
          const res = await fetch(
            'https://adebgs.online/backend-ade-taxi/api/driver-counts'
          );
          if (!mounted) return;
          if (res.ok) {
            const json = await res.json();
            if (json && typeof json.drivers === 'number')
              applyDriverCount(json.drivers);
          }
        } catch (e) {
          // ignore, will retry
        } finally {
          driverUpdateTimerRef.current = setTimeout(fetchCounts, 5000);
        }
      };
      fetchCounts();
    };

    // connection watcher: update socketConnected and start fallback if needed
    const connWatcher = setInterval(async () => {
      try {
        const connected = await waitForConnect(1000)
          .then(() => true)
          .catch(() => false);
        if (!mounted) return;
        if (connected !== connectionStateRef.current.connected) {
          connectionStateRef.current.connected = connected;
          setSocketConnected(connected);
          if (!connected) startFallbackPolling();
          else {
            if (driverUpdateTimerRef.current) {
              clearTimeout(driverUpdateTimerRef.current);
              driverUpdateTimerRef.current = null;
            }
          }
        }
      } catch {}
    }, 2000);

    // AppState: ensure socket init on active
    const appStateSub = AppState.addEventListener('change', (next) => {
      try {
        if (next === 'active') {
          initSocket();
        }
      } catch (e) {
        safeLog('appstate-socket', e);
      }
    });

    return () => {
      mounted = false;
      try {
        offDriverList?.();
      } catch {}
      try {
        if (driverUpdateTimerRef.current) {
          clearTimeout(driverUpdateTimerRef.current);
          driverUpdateTimerRef.current = null;
        }
      } catch {}
      try {
        clearInterval(connWatcher);
      } catch {}
      try {
        appStateSub.remove();
      } catch {}
      // do not disconnect socket globally here unless you want to fully tear down:
      // disconnectSocket();
    };
  }, []);

  /* ---------------------------
     Render
     --------------------------- */
  return (
    <ScrollView
      ref={scrollRef}
      className="flex-1 bg-background"
      stickyHeaderIndices={[0]}
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      {/* header area */}
      <View className="bg-background px-4 pt-6 pb-2">
        <HeaderHome onProfilePress={() => page.push('/beranda_user/user')}/>
      </View>

      <View
      className="px-6 pt-6"
      onLayout={() => {
        if (!startedRef.current) {
          startedRef.current = true;
          setTimeout(() => {
            start();
          }, 600);
        }
      }}
      >
        {/* search / quick action (large) */}
        <CopilotStep
          text="Tekan untuk mulai mencari lokasi tujuan Anda"
          order={1}
          name="information"
        >
          <WalkView
            style={{
              backgroundColor: '#fff',
              borderRadius: 12,
            }}
          >
            <Pressable
              onPress={handleCariPress}
              disabled={isLoading}
              className={`flex-row items-center gap-4 px-5 py-5 w-full rounded-2xl bg-card`}
              activeOpacity={0.9}
              style={{ 
                shadowColor: '#909090',
                shadowOffset: { width: 0, height: 4 },
                shadowRadius: 4,
                elevation: 5,
                borderWidth: 1, borderColor: 'rgba(255,255,255,0.03)' }}
            >
              <Image
                source={iconPinMap}
                resizeMode="contain"
                className="w-10 h-10"
              />
              
                <Text className="text-foreground text-lg">
                  Cari lokasi atau tujuan
                </Text>
            </Pressable>
          </WalkView> 
        </CopilotStep>
        

        {/* driver card large */}
        <View
          onLayout={(e) => setAnchorY(e.nativeEvent.layout.y)}
          style={{
            marginTop: 18,
            borderRadius: 14,
            padding: 16,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.03)',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          className="bg-card"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
              }}
              className="bg-gray-100 rounded-lg"
            >
              <Text style={{ fontSize: 28, color: '#34D399' }}>🚖</Text>
            </View>
            <View>
              <Text
                className="text-foreground"
                style={{ fontWeight: '800', fontSize: 18 }}
              >
                Driver Online
              </Text>
              <Text className="text-gray-400" style={{ marginTop: 6 }}>
                Siap menerima penumpang
              </Text>
            </View>
          </View>

          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ color: '#34D399', fontWeight: '900', fontSize: 28 }}>
              {driverCount}
            </Text>
            <Text style={{ color: '#9FB3C8', fontSize: 12, marginTop: 6 }}>
              {socketConnected ? 'Realtime' : 'Offline'}
            </Text>
          </View>
        </View>

        {/* tips */}
        <View
          style={{
            marginTop: 18,
            borderRadius: 14,
            padding: 16,
          }}
          className="bg-gray-200"
        >
          <Text
            style={{
              fontWeight: '700',
              fontSize: 16,
              marginBottom: 8,
            }}
            className="text-foreground"
          >
            Tips cepat
          </Text>
          <View
            style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}
          >
            <Text style={{ fontSize: 18 }} className="text-gray-500">
              •
            </Text>
            <Text className="text-gray-400">
              Tekan “Cari lokasi” untuk memilih tujuan Anda dengan cepat.
            </Text>
          </View>
          <View
            style={{
              flexDirection: 'row',
              gap: 10,
              alignItems: 'flex-start',
              marginTop: 8,
            }}
          >
            <Text style={{ fontSize: 18 }} className="text-gray-500">
              •
            </Text>
            <Text className="text-gray-400">
              Gunakan tombol fitur untuk akses cepat ke fungsi penting.
            </Text>
          </View>
        </View>

        {/* fitur grid (lebih lapang) */}
        <View style={{ marginTop: 20 }}>
          <FeaturesGrid
            features={appFeatures.map((it) => ({
              ...it,
              badge:
                it.badgeKey === 'driverCount'
                  ? String(driverCount || 0)
                  : it.badge,
              color: it.color || '#16a34a',
            }))}
            columns={2}
            pagePush={(route) => page.push(route)}
          />
        </View>
      </View>

      {isLoading && (
        <View
          style={{zIndex: 999999999 }}
          className="absolute inset-0 bg-black/60 flex items-center justify-center"
          pointerEvents="auto"
        >
          <View className="bg-gray-500/70 px-4 py-3 rounded-lg items-center">
            <ActivityIndicator size="large" color="#ffffff" />
            <Text className="text-white mt-2 font-semibold">loading...</Text>
          </View>
        </View>
      )}
    </ScrollView>
  );
}
