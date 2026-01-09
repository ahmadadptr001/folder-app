import { useRouter } from 'expo-router';
import { ArrowLeft, Car, Filter, Wallet } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  Text,
  View,
} from 'react-native';
import { getDriverByID, getDriverHistory } from '../../lib/driver';
import { formatTanggal } from '../../utils/tanggal';
import AsyncStorage from '@react-native-async-storage/async-storage';

function isToday(dateStr) {
  const date = new Date(dateStr);
  const today = new Date();
  return (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  );
}

function isThisWeek(dateStr) {
  const date = new Date(dateStr);
  const today = new Date();
  const diffTime = today - date;
  const diffDays = diffTime / (1000 * 60 * 60 * 24);
  return diffDays <= 7;
}

export default function Riwayat() {
  const page = useRouter();
  const [semuaRiwayat, setSemuaRiwayat] = useState([]);
  const [idChoice, setIdChoice] = useState(1);
  const [sortOrder, setSortOrder] = useState('desc'); // 'desc' = terbaru, 'asc' = terlama
  const [isLoading, setIsLoading] = useState(false);
  const [showSort, setShowSort] = useState(false);

  const tagItems = useMemo(
    () => [
      { id: 1, name: 'Semua' },
      { id: 2, name: 'Hari Ini' },
      { id: 3, name: 'Minggu Ini' },
    ],
    []
  );

  useEffect(() => {
    (async () => {
      const data = await AsyncStorage.getItem('user')
      setIsLoading(true);
      const customerID = JSON.parse(data).id;

      const riwayat = await getDriverHistory(customerID);
      const enriched = await Promise.all(
        riwayat.map(async (item) => {
          const driver = await getDriverByID(item.driver_id);
          return { ...item, driver };
        })
      );
      setSemuaRiwayat(enriched);
      setIsLoading(false);
    })();
  }, []);

  const filteredRiwayat = useMemo(() => {
    let data = semuaRiwayat;
    if (idChoice === 2) data = data.filter((item) => isToday(item.created_at));
    if (idChoice === 3)
      data = data.filter((item) => isThisWeek(item.created_at));
    return [...data].sort((a, b) => {
      const da = new Date(a.created_at);
      const db = new Date(b.created_at);
      return sortOrder === 'desc' ? db - da : da - db;
    });
  }, [semuaRiwayat, idChoice, sortOrder]);

  const renderItem = useCallback(({ item }) => {
    const harga = Math.floor(Number(item.fare)).toLocaleString('id-ID');
    const tanggal = formatTanggal(String(item.created_at));

    return (
      <View className="p-6 rounded-md shadow-md/20 bg-white mt-4">
        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View
              className="p-3"
              style={{
                backgroundColor: 'rgb(59 130 246 / 0.2)',
                borderRadius: 50,
              }}
            >
              <Car fill={'#60a5fa'} stroke={'#60a5fa'} />
            </View>

            <View>
              <Text
                className="font-semibold text-lg text-wrap"
                numberOfLines={1}
              >
                {item.driver?.name} (Pengemudi)
              </Text>
              <Text className="mt-1">{tanggal}</Text>
            </View>
          </View>

          <View className="px-3 py-2 bg-green-500 rounded-full">
            <Text className="text-white">{item.status}</Text>
          </View>
        </View>

        <View className="pt-2 px-4 flex-row justify-between items-center gap-2 border-t mt-10 border-gray-100">
          <View className="flex-row gap-2 items-center">
            <Wallet size={18} />
            <Text>Biaya perjalanan</Text>
          </View>
          <Text className="font-bold text-xl">Rp. {harga}</Text>
        </View>
      </View>
    );
  }, []);

  return (
    <View className="flex-1 bg-white">
      {/* header */}
      <View className="flex-row p-7 items-center justify-between relative">
        <Pressable onPress={() => page.replace('/beranda_user/beranda')}>
          <ArrowLeft />
        </Pressable>
        <Text className="text-2xl font-semibold">Riwayat Perjalanan</Text>
        <Pressable onPress={() => setShowSort(!showSort)}>
          <Filter size={20} color="black" />
        </Pressable>

        {showSort && (
          <View
            style={{
              position: 'absolute',
              top: 60,
              right: 20,
              zIndex: 100,
              backgroundColor: '#fff',
              borderRadius: 8,
              shadowColor: '#000',
              shadowOpacity: 0.1,
              shadowRadius: 6,
              elevation: 4,
              paddingVertical: 8,
              width: 150,
            }}
          >
            <Pressable
              onPress={() => {
                setSortOrder('desc');
                setShowSort(false);
              }}
              style={{ padding: 10 }}
            >
              <Text
                style={{ color: sortOrder === 'desc' ? '#0284c7' : '#000' }}
              >
                Terbaru {sortOrder === 'desc' ? '✓' : ''}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setSortOrder('asc');
                setShowSort(false);
              }}
              style={{ padding: 10 }}
            >
              <Text style={{ color: sortOrder === 'asc' ? '#0284c7' : '#000' }}>
                Terlama {sortOrder === 'asc' ? '✓' : ''}
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* tags */}
      <View className="p-7 flex-row items-center gap-3 mt-2">
        {tagItems.map((item) => (
          <Pressable key={item.id} onPress={() => setIdChoice(item.id)}>
            <View
              className="p-3 px-5"
              style={{
                borderRadius: 20,
                backgroundColor: item.id === idChoice ? '#0284c7' : '#e5e7eb',
              }}
            >
              <Text
                className="font-semibold"
                style={{ color: item.id === idChoice ? '#fff' : '#000' }}
              >
                {item.name}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>

      {/* main content */}
      {isLoading ? (
        <View className="flex-1 justify-center items-center">
          <ActivityIndicator size="large" color="#0284c7" />
          <Text className="mt-4 text-gray-500">Memuat data...</Text>
        </View>
      ) : (
        <FlatList
          className="flex-1 bg-gray-50 p-4"
          data={filteredRiwayat}
          renderItem={renderItem}
          keyExtractor={(item, index) => index.toString()}
          ListEmptyComponent={() => (
            <View className="items-center justify-center mt-20">
              <Text className="text-gray-500 text-lg">
                Tidak ada riwayat perjalanan
              </Text>
            </View>
          )}
        />
      )}
    </View>
  );
}
