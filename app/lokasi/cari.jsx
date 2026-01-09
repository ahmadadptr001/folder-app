import { useRouter } from 'expo-router';
import { ArrowLeft, Clock, MapPin, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';

import ConfirmLocationButton from '../../components/ConfirmLocationButton';
import HelpSearch from '../../components/HelpSearch';
import PinMapEnd from '../../components/icons/PinMapEnd';
import PinMapStart from '../../components/icons/PinMapStart';
import ThreeDots from '../../components/icons/ThreeDots';
import SearchHistorySkeleton from '../../components/SearchHistorySkeleton';
import SuggestionItem from '../../components/SuggestionItem';
import useCurrentLocation from '../../hooks/useCurrentLocation';
import { getDataUser } from '../../lib/ambilDataUser';
import { getSearchHistory } from '../../lib/ambilRiwayatPencarian';
import { saveSearchHistory } from '../../lib/simpanRiwayatPencarian';
import {
    getPlaceDetails,
    placesAutocomplete,
} from '../../services/googlePlaces';

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    emitCustomerLocation,
    emitCustomerProfile,
    initSocket,
} from '../../lib/socket';

const WINDOW_HEIGHT = Dimensions.get('window').height;
const MANUAL_HISTORY_LIMIT = 7;
const CONTENT_PADDING_BOTTOM = 24;

function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // radius bumi dalam meter
    const toRad = (deg) => (deg * Math.PI) / 180;

    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // meter
}

function estimateDuration(distanceMeters, avgSpeedKmh = 40) {
    const speedMs = (avgSpeedKmh * 1000) / 3600;
    const seconds = distanceMeters / speedMs;
    return seconds / 60; // menit
}

export default function Cari() {
    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const router = useRouter();
    const {
        coords,
        address,
        loading: locLoading,
        error: locError,
    } = useCurrentLocation();

    // 🔹 Init socket sekali saat screen mount
    useEffect(() => {
        initSocket();
        (async() => {
            const data = await AsyncStorage.getItem('user')
            const email_ = JSON.parse(data)?.email
            setEmail(email_)
        })()
    }, []);

    const [formData, setFormData] = useState({
        origin: { text: '', coords: null, place_id: null, isCurrent: null },
        destination: { text: '', coords: null, place_id: null },
    });

    const [activeField, setActiveField] = useState('destination');
    const [suggestions, setSuggestions] = useState([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [loadingSuggestions, setLoadingSuggestions] = useState(false);

    const abortRef = useRef(null);
    const debounceRef = useRef(null);
    const prefilledOnceRef = useRef(false);

    const [loadingHistory, setLoadingHistory] = useState(true);
    const [riwayatPencarian, setRiwayatPencarian] = useState([]);
    const [historyError, setHistoryError] = useState(null);
    const [borderColorOrigin, setBorderColorOrigin] = useState('#6b7280');
    const [borderColorDestionation, setBorderColorDestionation] =
        useState('#6b7280');

    // ambil data user untuk payload profil
    const [distance, setDistance] = useState(null);
    const [duration, setDuration] = useState(null);

    useEffect(() => {
        if (formData.origin.coords && formData.destination.coords) {
            const origin_ = formData.origin.coords;
            const destination_ = formData.destination.coords;
            const dMeters = haversineDistance(
                origin_?.latitude,
                origin_?.longitude,
                destination_?.latitude,
                destination_?.longitude
            );
            const dKm = dMeters / 1000;
            const durMinutes = estimateDuration(dMeters, 40);

            setDistance(dKm.toFixed(2));
            setDuration(durMinutes.toFixed(2));
        }
    }, [formData]);

    console.log('distance: ', distance);
    console.log('duration: ', duration);
    const userRef = useRef(null);
    useEffect(() => {
        if (!email) return;
        (async () => {
            try {
                const u = await getDataUser(email);
                userRef.current = u ?? null;
            } catch {}
        })();
    }, [email]);

    // **Setter stabil:**
    const setField = useCallback((field, value) => {
        setFormData((prev) => ({
            ...prev,
            [field]: { ...prev[field], ...value },
        }));
    }, []);

    // **Item lokasi saat ini (virtual):**
    const currentLocationItem = useMemo(() => {
        if (!coords && !address) return null;
        return {
            id: 'current_location',
            place_id: 'current_location',
            title: 'LOKASI SAYA SAAT INI',
            description: address ?? null,
            coords: coords ?? null, // { latitude, longitude }
            type: 'current',
        };
    }, [coords, address]);

    // **Prefill origin sekali:**
    useEffect(() => {
        if (
            !prefilledOnceRef.current &&
            !formData.origin.text &&
            (coords || address)
        ) {
            setField('origin', {
                text: 'LOKASI SAYA SAAT INI',
                coords: coords ?? null,
                place_id: null,
                isCurrent: true,
            });
            prefilledOnceRef.current = true;
        }
    }, [address, coords, formData.origin.text, setField]);

    // **Load riwayat:**
    useEffect(() => {
        if (!email) return;
        let mounted = true;
        (async () => {
            setLoadingHistory(true);
            setHistoryError(null);
            try {
                const user = await getDataUser(email);
                const history = user?.id ? await getSearchHistory(user.id) : [];
                if (!mounted) return;
                setRiwayatPencarian(Array.isArray(history) ? history : []);
            } catch (err) {
                if (mounted) setHistoryError('Gagal memuat riwayat');
            } finally {
                if (mounted) setLoadingHistory(false);
            }
        })();
        return () => {
            mounted = false;
        };
    }, [email]);

    // **Simpan riwayat (optimistic):**
    const saveAndReloadHistory = useCallback(async (payload) => {
        if (!email) return;
        try {
            const user = await getDataUser(email);
            const userId = user?.id;
            if (!userId) return null;
            console.log('payload: ', payload);
            const row = {
                userId,
                title: payload.title,
                subtitle: payload.subtitle ?? null,
                place_id: payload.place_id ?? null,
                latitude: payload.latitude ?? null,
                longitude: payload.longitude ?? null,
                raw_query: payload.raw_query ?? payload.title ?? null,
            };

            const optimistic = {
                id: `tmp-${Date.now()}`,
                title: row.title,
                subtitle: row.subtitle,
                place_id: row.place_id,
                latitude: row.latitude,
                longitude: row.longitude,
                raw_query: row.raw_query,
                created_at: new Date().toISOString(),
            };
            setRiwayatPencarian((prev) => [optimistic, ...prev]);

            await saveSearchHistory(row);

            const history = await getSearchHistory(userId);
            setRiwayatPencarian(Array.isArray(history) ? history : []);
            return true;
        } catch (err) {
            console.warn('saveAndReloadHistory error', err);
            setRiwayatPencarian((prev) =>
                prev.filter((i) => !String(i.id).startsWith('tmp-'))
            );
            return null;
        }
    }, [email]);

    // **Autocomplete (debounce + abort):**
    const onChangeField = useCallback(
        (field, text) => {
            setActiveField(field);
            setField(field, {
                text,
                coords: null,
                place_id: null,
                isCurrent: false,
            });

            if (!text || !text.trim()) {
                if (debounceRef.current) clearTimeout(debounceRef.current);
                if (abortRef.current) {
                    try {
                        abortRef.current.abort();
                    } catch {}
                    abortRef.current = null;
                }
                setSuggestions([]);
                setShowSuggestions(false);
                setLoadingSuggestions(false);
                return;
            }

            setShowSuggestions(true);
            setLoadingSuggestions(true);

            if (debounceRef.current) clearTimeout(debounceRef.current);
            debounceRef.current = setTimeout(async () => {
                if (abortRef.current) {
                    try {
                        abortRef.current.abort();
                    } catch {}
                    abortRef.current = null;
                }
                const controller = new AbortController();
                abortRef.current = controller;

                try {
                    const res = await placesAutocomplete(text, {
                        locationBias: coords
                            ? { ...coords, radius: 50000 }
                            : undefined,
                        signal: controller.signal,
                    });
                    setSuggestions(Array.isArray(res) ? res : []);
                    setShowSuggestions(true);
                } catch (err) {
                    if (err?.name !== 'AbortError') {
                        console.warn('placesAutocomplete error', err);
                        setSuggestions([]);
                        setShowSuggestions(true);
                    }
                } finally {
                    setLoadingSuggestions(false);
                    abortRef.current = null;
                }
            }, 300);
        },
        [coords, setField]
    );

    useEffect(() => {
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            if (abortRef.current) {
                try {
                    abortRef.current.abort();
                } catch {}
                abortRef.current = null;
            }
        };
    }, []);

    // **Normalize coords helper for emits**
    function normalizeCoordsForEmit(c) {
        if (!c) return null;
        const lat = Number(c.latitude ?? c.lat ?? c.latitud ?? NaN);
        const lng = Number(c.longitude ?? c.lng ?? c.long ?? NaN);
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
        return { lat, lng };
    }

    // **Select suggestion:**
    const onSelectSuggestion = useCallback(
        async (item) => {
            if (!item) return;

            // If user picks "current location", set origin and emit a location snapshot
            if (item.place_id === 'current_location') {
                const textToSet = item.title ?? 'LOKASI SAYA SAAT INI';
                const coordsFromPlace = item.coords ?? coords ?? null;
                setField(activeField, {
                    text: textToSet,
                    coords: coordsFromPlace, // { latitude, longitude }
                    place_id: null,
                    isCurrent: true,
                });

                setShowSuggestions(false);
                setSuggestions([]);

                // Save to history (async)
                (async () => {
                    try {
                        await saveAndReloadHistory({
                            title: textToSet,
                            subtitle: item.description ?? null,
                            place_id: null,
                            latitude: coordsFromPlace?.latitude ?? null,
                            longitude: coordsFromPlace?.longitude ?? null,
                            raw_query: item.description ?? textToSet,
                        });
                    } catch (e) {
                        console.warn('save history failed', e);
                    }
                })();

                // NEW: emit customer location snapshot (best-effort) so server has initial coords
                try {
                    const normalized = normalizeCoordsForEmit(coordsFromPlace);
                    if (normalized) {
                        const payload = {
                            rideId: null, // no ride yet in search screen
                            id: userRef.current?.id ?? null,
                            role: 'customer',
                            coords: normalized,
                            user: {
                                id: userRef.current?.id ?? null,
                                email: userRef.current?.email ?? null,
                            },
                        };
                        console.log(
                            'emitCustomerLocation (select current) ->',
                            payload
                        );
                        emitCustomerLocation(payload);
                    }
                } catch (e) {
                    console.warn(
                        'emitCustomerLocation (select current) error',
                        e
                    );
                }

                return;
            }

            let details = null;
            try {
                details = await getPlaceDetails(item.place_id || item.id);
            } catch (err) {
                console.warn('getPlaceDetails error', err);
            }
            const coordsFromPlace = details?.coords ?? item.coords ?? null; // { latitude, longitude }
            const textToSet =
                details?.name ?? item.title ?? item.description ?? item.title;
            const subtitle = details?.address ?? item.subtitle ?? null;
            const placeId = details?.id ?? item.place_id ?? null;

            setField(activeField, {
                text: textToSet,
                coords: coordsFromPlace,
                place_id: placeId,
            });
            setShowSuggestions(false);
            setSuggestions([]);

            (async () => {
                try {
                    await saveAndReloadHistory({
                        title: textToSet,
                        subtitle,
                        place_id: placeId,
                        latitude: coordsFromPlace?.latitude ?? null,
                        longitude: coordsFromPlace?.longitude ?? null,
                        raw_query: item.description ?? item.title ?? textToSet,
                    });
                } catch (e) {
                    console.warn('save history failed', e);
                }
            })();
        },
        [activeField, coords, saveAndReloadHistory, setField]
    );

    // **Renderers:**
    const renderSuggestionItem = useCallback(
        ({ item }) => {
            if (
                item?.place_id === 'current_location' ||
                item?.type === 'current'
            ) {
                return (
                    <TouchableOpacity
                        onPress={() => onSelectSuggestion(item)}
                        className="flex-row items-center px-4 py-3 border-b border-gray-200"
                        accessibilityRole="button"
                        accessibilityLabel="Pilih lokasi saya saat ini"
                    >
                        <View className="mr-3">
                            <MapPin color="#60a5fa" width={20} height={20} />
                        </View>
                        <View className="flex-1">
                            <Text className="text-gray-500 text-base font-semibold">
                                LOKASI SAYA SAAT INI
                            </Text>
                            {item.description ? (
                                <Text className="text-gray-400 text-sm">
                                    {item.description}
                                </Text>
                            ) : null}
                        </View>
                    </TouchableOpacity>
                );
            }
            return <SuggestionItem item={item} onPress={onSelectSuggestion} />;
        },
        [onSelectSuggestion]
    );

    const renderHistoryItem = useCallback(
        ({ item }) => {
            if (
                item?.place_id === 'current_location' ||
                item?.type === 'current'
            ) {
                return (
                    <TouchableOpacity
                        onPress={() => onSelectSuggestion(item)}
                        className="flex-row items-center px-4 py-3 border-b border-gray-200"
                        accessibilityRole="button"
                        accessibilityLabel="Pilih lokasi saya saat ini dari riwayat"
                    >
                        <View className="mr-3">
                            <MapPin color="#60a5fa" width={18} height={18} />
                        </View>
                        <View className="flex-1">
                            <Text className="text-gray-500 text-base font-semibold">
                                LOKASI SAYA SAAT INI
                            </Text>
                            {item.description ? (
                                <Text className="text-sm text-gray-400">
                                    {item.description}
                                </Text>
                            ) : null}
                        </View>
                    </TouchableOpacity>
                );
            }

            return (
                <TouchableOpacity
                    onPress={() => onSelectSuggestion(item)}
                    className="flex-row items-center px-4 py-3 border-b border-gray-200"
                    accessibilityRole="button"
                    accessibilityLabel={`Pilih riwayat ${item.title ?? ''}`}
                >
                    <View className="mr-3">
                        <Clock color="#9CA3AF" width={16} height={16} />
                    </View>
                    <View className="flex-1">
                        <Text className="text-foreground">
                            {item.title ?? item.name ?? ''}
                        </Text>
                        {item.subtitle ? (
                            <Text className="text-gray-400 text-sm">
                                {item.subtitle}
                            </Text>
                        ) : null}
                    </View>
                </TouchableOpacity>
            );
        },
        [onSelectSuggestion]
    );

    const dataSuggestions = useMemo(() => {
        const list = Array.isArray(suggestions) ? suggestions : [];
        return currentLocationItem ? [currentLocationItem, ...list] : list;
    }, [suggestions, currentLocationItem]);

    const dataHistory = useMemo(() => {
        const list = Array.isArray(riwayatPencarian)
            ? riwayatPencarian.slice(0, MANUAL_HISTORY_LIMIT)
            : [];
        return currentLocationItem ? [currentLocationItem, ...list] : list;
    }, [riwayatPencarian, currentLocationItem]);

    const ListHeaderTitle = useCallback(
        () => (
            <View className="px-4 pt-2 pb-2 mt-7">
                <Text className=" text-2xl mb-2">
                    {showSuggestions ? 'Saran' : 'Terakhir'}
                </Text>
            </View>
        ),
        [showSuggestions]
    );

    const ListFooter = useCallback(
        () => (
            <View className="px-4 pb-16 mt-6">
                <Text className="text-2xl 3">Bantuan</Text>
                <HelpSearch />
            </View>
        ),
        []
    );

    const flatData = showSuggestions ? dataSuggestions : dataHistory;
    const renderItem = showSuggestions
        ? renderSuggestionItem
        : renderHistoryItem;

    const lokasiSaatIniLabel = useMemo(() => {
        if (locLoading) return 'Sedang mendeteksi lokasi Anda...';
        if (locError) return 'Pilih lokasi penjemputan';
        return formData.origin.text || 'Pilih lokasi penjemputan';
    }, [locLoading, locError, formData.origin.text]);

    // helper: bangun payload nested sesuai contoh logmu
    const buildProfilePayload = useCallback((fare = null) => {
        const u = userRef.current ?? {};
        return {
            id: u?.id ?? null,
            profile: {
                fare: fare != null ? Number(fare) : null,
                profile: {
                    avatar: u?.img ?? null,
                    name:
                        u?.fullname ??
                        u?.name ??
                        u?.email ??
                        'Pengguna',
                    phone: u?.phone ?? null,
                },
                user: {
                    id: u?.id ?? null,
                    email: u?.email ?? null,
                    fullname: u?.fullname ?? null
                },
            },
        };
    }, []);

    // 🔹 Konfirmasi: emit profil sekali lalu navigasi ke Konfirmasi
    const onConfirm = useCallback(
        async (payload) => {
            // Tentukan rideId konsisten (idealnya dari backend saat order dibuat)
            const rideId =
                payload.destPlaceId ||
                (payload.destinationLat && payload.destinationLng
                    ? `${payload.destinationLat},${payload.destinationLng}`
                    : `ride-${Date.now()}`);

            console.log('ride-id: ', rideId);

            // emit profil customer sekali (nested payload)
            try {
                const profilePayload = buildProfilePayload(null);
                await emitCustomerProfile(profilePayload).catch(() => {});
            } catch (e) {
                console.warn('emitCustomerProfile error', e);
            }

            // NEW: emit initial customer location (based on chosen origin) before navigation
            try {
                const originCoords = formData.origin.coords ?? coords ?? null;
                const normalized = normalizeCoordsForEmit(originCoords);
                if (normalized) {
                    const locPayload = {
                        rideId: rideId, // include rideId so server can attach snapshot if it wants
                        id: userRef.current?.id ?? null,
                        role: 'customer',
                        coords: normalized,
                        profile: {
                            avatar: userRef.current?.img ?? null,
                            name:
                                userRef.current?.fullname ??
                                userRef.current?.name ??
                                userRef.current?.email ??
                                'Pengguna',
                            phone: userRef.current?.phone ?? null,
                        },
                        user: {
                            id: userRef.current?.id ?? null,
                            email: userRef.current?.email ?? null,
                        },
                    };
                    console.log(
                        'emitCustomerLocation (onConfirm) ->',
                        locPayload
                    );
                    await emitCustomerLocation(locPayload);
                }
            } catch (e) {
                console.warn('emitCustomerLocation (onConfirm) error', e);
            }
            setLoading(false)
            // Navigasi ke Konfirmasi dengan membawa rideId
            router.push({
                pathname: '/lokasi/konfirmasi',
                params: {
                    originText: payload.originText,
                    originLat: payload.originLat,
                    place_id: payload.place_id,
                    originLng: payload.originLng,
                    destinationText: payload.destinationText,
                    destinationLat: payload.destinationLat,
                    destinationLng: payload.destinationLng,
                    destPlaceId: payload.destPlaceId,
                    rideId,
                    isCurrent: String(Boolean(formData.origin?.isCurrent)), // "true" atau "false"
                    distance,
                    duration,
                },
            });
        },
        [
            router,
            buildProfilePayload,
            formData.origin.coords,
            formData.origin?.isCurrent,
            coords,
        ]
    );

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            className="flex-1 bg-background"
        >
            <View className="w-full p-3 mt-2 flex-row gap-3 items-start">
                <View className="pt-3">
                    <TouchableOpacity
                        onPress={() => router.replace('/beranda_user/beranda')}
                    >
                        <ArrowLeft />
                    </TouchableOpacity>
                </View>

                <View className="flex-row flex-nowrap gap-3 flex-1">
                    <View className="gap-3 pt-3 items-center">
                        <PinMapStart className="fill-white" />
                        <ThreeDots className="fill-white" />
                        <PinMapEnd className="fill-white" />
                    </View>

                    <View className="flex-1">
                        <View
                            className="mt-0 flex-row items-center rounded-full border"
                            style={{ borderColor: borderColorOrigin }}
                        >
                            <TextInput
                                value={formData.origin.text}
                                onChangeText={(t) => onChangeField('origin', t)}
                                placeholder={lokasiSaatIniLabel}
                                placeholderTextColor="#6b7280"
                                returnKeyType="next"
                                onFocus={() => {
                                    setActiveField('origin');
                                    setShowSuggestions(true);
                                    setBorderColorDestionation('#2FBF71');
                                    setBorderColorOrigin('#2FBF71');
                                }}
                                className="flex-1 text-foreground text-lg p-4"
                            />
                            {formData.origin.text?.length > 0 ? (
                                <TouchableOpacity
                                    onPress={() =>
                                        setField('origin', {
                                            text: '',
                                            coords: null,
                                            place_id: null,
                                        })
                                    }
                                    className="pr-4"
                                    accessibilityLabel="Hapus lokasi awal"
                                >
                                    <X color="#9CA3AF" size={20} />
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <View
                            className="mt-4 flex-row items-center rounded-full border"
                            style={{ borderColor: borderColorDestionation }}
                        >
                            <TextInput
                                value={formData.destination.text}
                                onChangeText={(t) =>
                                    onChangeField('destination', t)
                                }
                                placeholder="Pilih lokasi tujuan Anda"
                                placeholderTextColor="#6b7280"
                                returnKeyType="search"
                                onFocus={() => {
                                    setActiveField('destination');
                                    setShowSuggestions(true);
                                    setBorderColorDestionation('#2FBF71');
                                    setBorderColorOrigin('#2FBF71');
                                }}
                                className="flex-1 text-foreground text-lg p-4"
                            />
                            {formData.destination.text?.length > 0 ? (
                                <TouchableOpacity
                                    onPress={() =>
                                        setField('destination', {
                                            text: '',
                                            coords: null,
                                            place_id: null,
                                        })
                                    }
                                    className="pr-4"
                                    accessibilityLabel="Hapus lokasi tujuan"
                                >
                                    <X color="#9CA3AF" size={20} />
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>
                </View>
            </View>

            <FlatList
                data={flatData}
                keyExtractor={(item, idx) =>
                    String(item?.id ?? item?.place_id ?? idx)
                }
                renderItem={renderItem}
                ListHeaderComponent={ListHeaderTitle}
                ListFooterComponent={ListFooter}
                ListEmptyComponent={() => {
                    if (showSuggestions) {
                        if (loadingSuggestions)
                            return (
                                <View className="p-4">
                                    <ActivityIndicator color="#fff" />
                                </View>
                            );
                        return (
                            <View className="bg-background p-3 rounded-md mx-4">
                                <Text className="text-gray-400">
                                    Tidak ada saran
                                </Text>
                            </View>
                        );
                    } else {
                        if (loadingHistory)
                            return (
                                <View className="p-4">
                                    <SearchHistorySkeleton />
                                </View>
                            );
                        return (
                            <View className="p-4">
                                <Text className="text-gray-400">
                                    Belum pernah melakukan pencarian
                                </Text>
                            </View>
                        );
                    }
                }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingBottom: CONTENT_PADDING_BOTTOM,
                }}
            />

            <ConfirmLocationButton
                loading={loading}
                origin={formData.origin}
                destination={formData.destination}
                onConfirm={() => {
                    setLoading(true)
                    onConfirm({
                        originText: formData.origin.text,
                        originLat: formData.origin.coords?.latitude,
                        originLng: formData.origin.coords?.longitude,
                        destinationText: formData.destination.text,
                        destinationLat: formData.destination.coords?.latitude,
                        destinationLng: formData.destination.coords?.longitude,
                        destPlaceId: formData.destination.place_id,
                    })
                }
                }
            />
        </KeyboardAvoidingView>
    );
}
