// Konfirmasi.jsx
import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Animated, TouchableOpacity, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import PinMapStart from '../../components/icons/PinMapStart';
import { darkMapStyle } from '../../styles/darkMapStyle';

import {
    emitCustomerLocation,
    emitCustomerProfile,
    getSocket,
    initSocket,
    joinRide,
    offLocationUpdate,
    onLocationUpdate,
} from '../../lib/socket';

import { Text } from '@/components/ui/text';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { getDataUser } from '../../lib/ambilDataUser';

const safeParse = (val) => {
    const num = parseFloat(val);
    return Number.isFinite(num) ? num : 0;
};

export default function Konfirmasi() {
    const router = useRouter();
    const {
        originText,
        originLat,
        originLng,
        destinationText,
        destinationLat,
        destinationLng,
        destPlaceId,
        rideId: paramRideId,
        isCurrent,
        distance,
        duration,
    } = useLocalSearchParams();

    const rideId = paramRideId ?? `ride-${Date.now()}`;
    const [openPopover, setOpenPopover] = useState(false);
    const originLocation = {
        latitude: safeParse(originLat),
        longitude: safeParse(originLng),
    };

    const destinationLocation = {
        latitude: safeParse(destinationLat),
        longitude: safeParse(destinationLng),
    };

    const [driverLocation, setDriverLocation] = useState(null);
    const [watching, setWatching] = useState(false);
    const watchRemRef = useRef(null);
    const driverHandlerRef = useRef(null);
    const mapRef = useRef(null);

    const scaleAnim = useRef(new Animated.Value(1)).current;
    const [userData, setUserData] = useState({});
    useEffect(() => {
        (async() => {
            const data = JSON.parse(await AsyncStorage.getItem('user'));
            const email = data?.email;
            const user_ = await getDataUser(email)
            setUserData(user_);
        })()
    }, []);

    const buildProfilePayload = useCallback((user = {}) => {
        const u = userData? userData : userData.user_metadata || {};
        return {
            id: user?.id ?? 'customer-app',
            profile: {
                fare: user.fare != null ? Number(u.fare) : null,
                profile: {
                    avatar: u?.img ?? null,
                    name: u?.fullname ?? 'Pengguna',
                    phone: u?.phone ?? null,
                    email: u?.email ?? null,
                },
                user: {
                    id: user.id ?? null,
                    email: user.email ?? null,
                },
            },
        };
    }, [userData]);

    useEffect(() => {
        let mounted = true;
        (async () => {
            try {
                initSocket();
                const s = getSocket();
                if (!s) return;

                if (!s.connected) {
                    await new Promise((res) => s.once('connect', res));
                }

                try {
                    joinRide(rideId);
                } catch (e) {
                    console.warn('joinRide error', e);
                }
                const uData = userData ? userData : userData?.user_metadata;
                try {
                    const payload = buildProfilePayload({
                        id: 'customer-app',
                        name: uData.fullname ?? 'Pengguna',
                        phone: uData.phone ?? null,
                        avatar: uData.img ?? null,
                        email: uData.email ?? null,
                        fare: null,
                    });
                    console.log('emitCustomerProfile (konfirmasi) ->', payload);
                    await emitCustomerProfile(payload).catch(() => {});
                } catch (e) {
                    console.warn('emitCustomerProfile error', e);
                }

                const handler = ({ role, coords, rideId: payloadRideId }) => {
                    try {
                        if (
                            payloadRideId &&
                            String(payloadRideId) !== String(rideId)
                        )
                            return;
                        if (
                            role === 'driver' &&
                            coords &&
                            coords.lat != null &&
                            coords.lng != null
                        ) {
                            setDriverLocation({
                                latitude: Number(coords.lat),
                                longitude: Number(coords.lng),
                            });
                        }
                    } catch (err) {
                        console.warn('driver location handler error', err);
                    }
                };
                driverHandlerRef.current = handler;
                onLocationUpdate(handler);
            } catch (err) {
                console.warn('Konfirmasi setup error', err);
            }
        })();

        return () => {
            try {
                if (driverHandlerRef.current)
                    offLocationUpdate(driverHandlerRef.current);
                else offLocationUpdate();
            } catch {}
            try {
                if (watchRemRef.current) {
                    watchRemRef.current();
                    watchRemRef.current = null;
                }
            } catch {}
            mounted = false;
        };
    }, [rideId, originText, buildProfilePayload]);

    useEffect(() => {
        if (!mapRef.current || !driverLocation) return;
        try {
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
        } catch {
            try {
                mapRef.current.animateToRegion(
                    {
                        latitude: driverLocation.latitude,
                        longitude: driverLocation.longitude,
                        latitudeDelta: 0.01,
                        longitudeDelta: 0.01,
                    },
                    700
                );
            } catch {}
        }
    }, [driverLocation]);

    const startWatcher = useCallback(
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

                try {
                    const payload = buildProfilePayload(userMeta);
                    console.log(
                        'emitCustomerProfile (startWatcher) ->',
                        payload
                    );
                    await emitCustomerProfile(payload).catch(() => {});
                } catch (e) {
                    console.warn(
                        'emitCustomerProfile on startWatcher error',
                        e
                    );
                }

                const sub = await Location.watchPositionAsync(
                    {
                        accuracy: Location.Accuracy.High,
                        timeInterval: 2000,
                        distanceInterval: 2,
                    },
                    async (pos) => {
                        try {
                            const coords = {
                                lat: pos.coords.latitude,
                                lng: pos.coords.longitude,
                            };
                            const payload = {
                                rideId,
                                id: userMeta.id ?? 'customer-app',
                                role: 'customer', // <-- ensure role is sent
                                coords: originLocation,
                                user: {
                                    id: userMeta.id ?? null,
                                    email: userMeta.email ?? null,
                                },
                            };
                            console.log(
                                'emitCustomerLocation (startWatcher) ->',
                                payload
                            );
                            await emitCustomerLocation(payload).catch(() => {});
                        } catch (e) {
                            console.warn('emitCustomerLocation error', e);
                        }
                    }
                );

                watchRemRef.current = () => sub.remove();
                setWatching(true);
            } catch (e) {
                console.warn('startWatcher error', e);
            }
        },
        [rideId, buildProfilePayload]
    );

    const stopWatcher = useCallback(() => {
        try {
            if (watchRemRef.current) {
                watchRemRef.current();
                watchRemRef.current = null;
            }
        } catch (e) {
            console.warn('stopWatcher error', e);
        } finally {
            setWatching(false);
        }
    }, []);

    const handleConfirm = useCallback(async () => {
        try {
            const uData = userData ? userData : userData?.user_metadata;
            await startWatcher({
                id: 'customer-app',
                email: uData.email,
                name: uData.fullname,
            });
            router.push({
                pathname: '/lokasi/biaya',
                params: {
                    latitude: originLocation.latitude,
                    longitude: originLocation.longitude,
                    destLat: destinationLocation.latitude,
                    destLng: destinationLocation.longitude,
                    originText,
                    distance,
                    duration,
                    destinationText,
                    destPlaceId,
                    rideId,
                    isCurrent,
                },
            });
        } catch (e) {
            console.warn('handleConfirm error', e);
            Alert.alert('Gagal', 'Terjadi kesalahan. Coba lagi.');
        }
    }, [
        startWatcher,
        router,
        originLocation.latitude,
        originLocation.longitude,
        destinationLocation.latitude,
        destinationLocation.longitude,
        originText,
        destinationText,
        destPlaceId,
        rideId,
    ]);

    const handleChangeOrigin = useCallback(() => {
        router.replace({
            pathname: '/lokasi/cari',
            params: {
                originText,
                originLat: originLocation.latitude,
                originLng: originLocation.longitude,
                destinationText,
                destinationLat: destinationLocation.latitude,
                destinationLng: destinationLocation.longitude,
                destPlaceId,
                rideId,
            },
        });
    }, [
        router,
        originText,
        originLocation.latitude,
        originLocation.longitude,
        destinationText,
        destinationLocation.latitude,
        destinationLocation.longitude,
        destPlaceId,
        rideId,
    ]);

    return (
        <View style={{ flex: 1, backgroundColor: '#0b1220' }}>
            <MapView
                ref={mapRef}
                style={{ flex: 1 }}
                initialRegion={{
                    latitude: originLocation.latitude || -6.2,
                    longitude: originLocation.longitude || 106.816666,
                    latitudeDelta: 0.01,
                    longitudeDelta: 0.01,
                }}
                customMapStyle={darkMapStyle}
            >
                <Marker
                    coordinate={originLocation}
                    title="Lokasi Awal"
                    description={originText}
                    onPress={handleChangeOrigin}
                >
                    <View
                        style={{
                            width: 48,
                            height: 48,
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: 24,
                            backgroundColor: 'rgba(37,99,235,0.12)',
                        }}
                    >
                        <Animated.View
                            style={{ transform: [{ scale: scaleAnim }] }}
                        >
                            <PinMapStart height={24} width={24} />
                        </Animated.View>
                    </View>
                </Marker>

                <Marker
                    coordinate={destinationLocation}
                    image={require('../../assets/tujuan.png')}
                    title="Lokasi Tujuan"
                    description={destinationText}
                />

                {driverLocation && (
                    <Marker
                        coordinate={driverLocation}
                        title="Driver"
                        description="Posisi driver real-time"
                    />
                )}
            </MapView>

            <View
                style={{
                    position: 'absolute',
                    bottom: 20,
                    left: 16,
                    right: 16,
                }}
            >
                <TouchableOpacity
                    onPress={handleConfirm}
                    style={{
                        backgroundColor: '#2563eb',
                        paddingVertical: 16,
                        borderRadius: 12,
                        alignItems: 'center',
                    }}
                >
                    <Text
                        style={{
                            color: '#fff',
                            fontWeight: '700',
                            fontSize: 16,
                        }}
                    >
                        Lanjutkan
                    </Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}
