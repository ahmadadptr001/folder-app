import * as Clipboard from 'expo-clipboard';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Share,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import HeaderWithBack from '../../components/HeaderWithBack';
import MapBoxView from '../../components/MapBoxView';
import { darkMapStyle } from '../../styles/darkMapStyle';

// Icon libs (install react-native-vector-icons or use Expo's built-in)
import Feather from 'react-native-vector-icons/Feather';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// helper format waktu
function formatTime(ts) {
  try {
    if (!ts) return '-';
    const d = new Date(ts);
    return d.toLocaleString();
  } catch {
    return '-';
  }
}

export default function BagikanLokasi() {
  const watcherRef = useRef(null);
  const mountedRef = useRef(true);

  const [pos, setPos] = useState([0, 0]); // [lat, lon]
  const [isReady, setIsReady] = useState(false);
  const [gpsInfo, setGpsInfo] = useState(null); // { permission, servicesEnabled, accuracy, timestamp }
  const [isSharing, setIsSharing] = useState(false);

  // Build shareable links
  const buildGoogleMapsLink = (lat, lon) =>
    `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`;
  const buildWazeLink = (lat, lon) =>
    `https://waze.com/ul?ll=${lat}%2C${lon}&navigate=yes`;

  // Start watcher: request permission, last known, then watchPositionAsync
  useEffect(() => {
    mountedRef.current = true;

    const start = async () => {
      try {
        const services = await Location.hasServicesEnabledAsync();
        const permReq = await Location.requestForegroundPermissionsAsync();
        const permission = permReq?.status ?? 'undetermined';

        setGpsInfo((p) => ({
          ...(p || {}),
          permission,
          servicesEnabled: services,
        }));

        // quick last known
        try {
          const last = await Location.getLastKnownPositionAsync();
          if (last?.coords && mountedRef.current) {
            setPos([last.coords.latitude, last.coords.longitude]);
            setIsReady(true);
            setGpsInfo((p) => ({
              ...(p || {}),
              lat: last.coords.latitude,
              lon: last.coords.longitude,
              accuracy: last.coords.accuracy ?? null,
              timestamp: last.timestamp ?? Date.now(),
            }));
          }
        } catch {}

        if (permission !== 'granted' || !services) {
          setIsReady(false);
          return;
        }

        // start realtime watcher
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
            setIsReady(true);
            setGpsInfo((p) => ({
              ...(p || {}),
              lat: latitude,
              lon: longitude,
              accuracy: accuracy ?? p?.accuracy,
              timestamp: location.timestamp ?? Date.now(),
            }));
          }
        );
      } catch (e) {
        console.warn('start watcher error', e);
        setIsReady(false);
      }
    };

    start();

    return () => {
      mountedRef.current = false;
      try {
        watcherRef.current?.remove();
      } catch {}
    };
  }, []);

  // Compose share text
  const composeShareText = (lat, lon) => {
    const maps = buildGoogleMapsLink(lat, lon);
    return `Ini lokasi saya\n\nKoordinat: ${lat.toFixed(6)}, ${lon.toFixed(
      6
    )}\nAkurasi: ${
      gpsInfo?.accuracy ? `${Math.round(gpsInfo.accuracy)} m` : '-'
    }\nWaktu: ${formatTime(gpsInfo?.timestamp)}\n\nBuka di peta: ${maps}`;
  };

  // Copy link to clipboard
  const handleCopy = async () => {
    try {
      if (!isReady) {
        Alert.alert(
          'Lokasi belum tersedia',
          'Tunggu hingga lokasi terdeteksi.'
        );
        return;
      }
      const [lat, lon] = pos;
      const link = buildGoogleMapsLink(lat, lon);
      if (Platform.OS === 'web' && navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        await Clipboard.setStringAsync(link);
      }
      Alert.alert('Tersalin', 'Tautan lokasi telah disalin ke clipboard.');
    } catch (e) {
      console.warn('copy error', e);
      Alert.alert('Gagal menyalin', 'Terjadi kesalahan saat menyalin tautan.');
    }
  };

  // Share via native share sheet
  const handleShare = async () => {
    if (!isReady) {
      Alert.alert('Lokasi belum tersedia', 'Tunggu hingga lokasi terdeteksi.');
      return;
    }
    setIsSharing(true);
    try {
      const [lat, lon] = pos;
      const text = composeShareText(lat, lon);
      await Share.share(
        {
          title: 'Lokasi saya',
          message: text,
          url: buildGoogleMapsLink(lat, lon),
        },
        { dialogTitle: 'Bagikan lokasi' }
      );
    } catch (e) {
      console.warn('share error', e);
    } finally {
      setIsSharing(false);
    }
  };

  // Open in external maps (Google Maps or Waze)
  const handleOpenInMaps = async (provider = 'google') => {
    if (!isReady) {
      Alert.alert('Lokasi belum tersedia', 'Tunggu hingga lokasi terdeteksi.');
      return;
    }
    const [lat, lon] = pos;
    const url =
      provider === 'waze'
        ? buildWazeLink(lat, lon)
        : buildGoogleMapsLink(lat, lon);
    try {
      const supported = await Linking.canOpenURL(url);
      if (!supported) {
        Alert.alert(
          'Tidak dapat membuka',
          'Perangkat tidak mendukung membuka aplikasi peta.'
        );
        return;
      }
      await Linking.openURL(url);
    } catch (e) {
      console.warn('open maps error', e);
      Alert.alert(
        'Gagal membuka peta',
        'Terjadi kesalahan saat membuka aplikasi peta.'
      );
    }
  };

  // Large circular icon button component using vector icons
  const IconButton = ({
    onPress,
    IconComponent,
    iconName,
    size = 30,
    accessibilityLabel,
  }) => (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.88}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{
        width: 76,
        height: 76,
        borderRadius: 20,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        marginHorizontal: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 10,
        elevation: 4,
      }}
    >
      {IconComponent ? (
        <IconComponent
          name={iconName}
          size={size}
          color="#000"
        />
      ) : (
        // fallback emoji if icon lib not available
        <Text style={{ fontSize: 30 }} className='text-gray-500'>{iconName}</Text>
      )}
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#F9FAFB' }}>
      <HeaderWithBack
        title="Bagikan Lokasi"
        subtitle="Kirim lokasi Anda ke orang lain"
      />

      <View
        style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 28 }}
      >
        {/* Map (lebih besar untuk desain large) */}
        <View style={{ marginBottom: 14 }}>
          {isReady ? (
            <MapBoxView
              pos={pos}
              customMapStyle={darkMapStyle}
              height={360}
              showHeader={false}
            />
          ) : (
            <View
              className='bg-gray-100'
              style={{
                height: 360,
                borderRadius: 16,
                backgroundColor: '#',
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.02)',
              }}
            >
              <ActivityIndicator size="large" color="#FF6B6B" />
              <Text style={{ color: '#BFD7EA', marginTop: 10 }}>
                Mendeteksi lokasi...
              </Text>
            </View>
          )}
        </View>

        {/* Large icon-only action row (vector icons used) */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'center',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <IconButton
            onPress={handleCopy}
            IconComponent={Feather}
            iconName="copy"
            size={28}
            accessibilityLabel="Salin tautan lokasi"
          />
          <IconButton
            onPress={handleShare}
            IconComponent={Feather}
            iconName="share-2"
            size={28}
            accessibilityLabel="Bagikan lokasi"
          />
          <IconButton
            onPress={() => handleOpenInMaps('google')}
            IconComponent={MaterialCommunityIcons}
            iconName="google-maps"
            size={28}
            accessibilityLabel="Buka di Google Maps"
          />
          <IconButton
            onPress={() => handleOpenInMaps('waze')}
            IconComponent={MaterialCommunityIcons}
            iconName="waze"
            size={28}
            accessibilityLabel="Buka di Waze"
          />
        </View>

        {/* small helper row: tiny labels for visual hint (optional, subtle) */}
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-around',
            marginBottom: 8,
          }}
        >
          <Text className='text-gray-500' style={{ fontSize: 12 }}>Salin</Text>
          <Text className='text-gray-500' style={{ fontSize: 12 }}>Bagikan</Text>
          <Text className='text-gray-500' style={{ fontSize: 12 }}>Maps</Text>
          <Text className='text-gray-500' style={{ fontSize: 12 }}>Waze</Text>
        </View>

      </View>
    </View>
  );
}
