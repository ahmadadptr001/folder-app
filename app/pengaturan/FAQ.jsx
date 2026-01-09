import { useRouter } from 'expo-router';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  Keyboard,
  LayoutAnimation,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';
import HeaderWithBack from '../../components/HeaderWithBack';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const FAQS = [
  {
    id: 'faq-1',
    q: 'Mengapa peta tidak muncul?',
    a: 'Periksa izin lokasi aplikasi dan pastikan Location Services aktif. Jika menggunakan emulator, coba di perangkat nyata. Jika masih bermasalah, laporkan melalui Pusat Bantuan.',
  },
  {
    id: 'faq-2',
    q: 'Bagaimana cara membagikan lokasi saya?',
    a: 'Buka fitur "Bagikan Lokasi", pilih metode berbagi (salin tautan atau bagikan lewat aplikasi pesan), lalu kirim ke kontak tujuan.',
  },
  {
    id: 'faq-3',
    q: 'Apa yang harus dilakukan jika driver terlambat?',
    a: 'Buka riwayat perjalanan, pilih perjalanan terkait, lalu gunakan tombol "Laporkan" untuk mengirim keluhan beserta bukti (foto/catatan).',
  },
  {
    id: 'faq-4',
    q: 'Bagaimana cara menggunakan voucher/promo?',
    a: 'Masuk ke halaman Promo, pilih voucher yang tersedia, lalu terapkan saat memilih metode pembayaran sebelum konfirmasi.',
  },
  {
    id: 'faq-5',
    q: 'Apakah data lokasi saya disimpan?',
    a: 'Data lokasi digunakan untuk menyediakan layanan (peta, estimasi, driver terdekat). Untuk detail penyimpanan dan hak Anda, lihat Kebijakan Privasi.',
  },
  {
    id: 'faq-6',
    q: 'Bagaimana cara mengubah metode pembayaran?',
    a: 'Buka Pengaturan > Pembayaran, lalu tambahkan atau pilih metode pembayaran yang diinginkan.',
  },
  {
    id: 'faq-7',
    q: 'Bisakah saya membatalkan pesanan?',
    a: 'Ya, pembatalan dapat dilakukan dari halaman detail perjalanan. Perhatikan kebijakan pembatalan dan biaya yang mungkin berlaku.',
  },
  {
    id: 'faq-8',
    q: 'Bagaimana cara menghubungi support?',
    a: 'Gunakan Pusat Bantuan > Email Support atau Telepon, atau kirim laporan melalui fitur "Laporkan Masalah".',
  },
];

function AccordionRow({ item, openId, setOpenId, query }) {
  const isOpen = openId === item.id;
  const matchesQuery =
    !query ||
    item.q.toLowerCase().includes(query.toLowerCase()) ||
    item.a.toLowerCase().includes(query.toLowerCase());
  if (!matchesQuery) return null;

  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenId(isOpen ? null : item.id);
  };

  return (
    <View style={{ marginBottom: 12 }}>
      <TouchableOpacity
        activeOpacity={0.86}
        onPress={toggle}
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#0F2433',
          padding: 14,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.02)',
        }}
      >
        <View style={{ flex: 1, marginRight: 8 }}>
          <Text style={{ color: '#E6EEF6', fontWeight: '700', fontSize: 15 }}>
            {item.q}
          </Text>
        </View>

        {isOpen ? (
          <ChevronUp color="#9FB3C8" />
        ) : (
          <ChevronDown color="#9FB3C8" />
        )}
      </TouchableOpacity>

      {isOpen && (
        <View
          style={{
            marginTop: 8,
            backgroundColor: '#0F2433',
            padding: 12,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.02)',
          }}
        >
          <Text style={{ color: '#BFD7EA', lineHeight: 20 }}>{item.a}</Text>
        </View>
      )}
    </View>
  );
}

export default function FaqLengkap() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [openId, setOpenId] = useState(null);
  const [showOnlyMatches, setShowOnlyMatches] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 220);
    return () => clearTimeout(t);
  }, [query]);

  const filtered = useMemo(() => {
    if (!debounced) return FAQS;
    const q = debounced.toLowerCase();
    return FAQS.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
    );
  }, [debounced]);

  const listToRender = showOnlyMatches && debounced ? filtered : FAQS;

  const clearSearch = () => {
    setQuery('');
    setDebounced('');
    Keyboard.dismiss();
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: '#0A192F' }}
      contentContainerStyle={{
        paddingHorizontal: 16,
        paddingBottom: 40,
        paddingTop: Platform.OS === 'ios' ? 12 : 8,
      }}
      keyboardShouldPersistTaps="handled"
    >
      <HeaderWithBack
        title="FAQ Lengkap"
        subtitle="Pertanyaan umum & jawaban"
      />

      {/* Search */}
      <View style={{ marginTop: 12 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: '#071422',
            borderRadius: 12,
            paddingHorizontal: 12,
            paddingVertical: 8,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.02)',
          }}
        >
          <Search color="#9FB3C8" size={18} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Cari pertanyaan atau kata kunci..."
            placeholderTextColor="#6B7C8A"
            style={{ flex: 1, color: '#E6EEF6', fontSize: 15, marginLeft: 8 }}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessible
            accessibilityLabel="Cari FAQ"
          />
          {query ? (
            <TouchableOpacity onPress={clearSearch} activeOpacity={0.8}>
              <X color="#9FB3C8" size={18} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View
          style={{
            flexDirection: 'row',
            marginTop: 10,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ color: '#9FB3C8', fontSize: 13 }}>
            {debounced
              ? `${filtered.length} hasil`
              : `${FAQS.length} pertanyaan`}
          </Text>

          <TouchableOpacity
            onPress={() => setShowOnlyMatches((s) => !s)}
            activeOpacity={0.85}
            style={{
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              backgroundColor: showOnlyMatches ? '#FF6B6B' : 'transparent',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.03)',
            }}
          >
            <Text
              style={{
                color: showOnlyMatches ? '#0A192F' : '#BFD7EA',
                fontWeight: '600',
                fontSize: 13,
              }}
            >
              {showOnlyMatches ? 'Hanya hasil' : 'Tampilkan semua'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* List */}
      <View style={{ marginTop: 16 }}>
        {listToRender.map((f) => (
          <AccordionRow
            key={f.id}
            item={f}
            openId={openId}
            setOpenId={setOpenId}
            query={debounced}
          />
        ))}

        {debounced && filtered.length === 0 && (
          <View
            style={{
              marginTop: 12,
              backgroundColor: '#0F2433',
              padding: 14,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.02)',
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#BFD7EA', marginBottom: 8 }}>
              Tidak ada hasil untuk pencarian Anda.
            </Text>
            <Text style={{ color: '#9FB3C8', fontSize: 13 }}>
              Coba kata kunci lain atau periksa ejaan.
            </Text>
          </View>
        )}
      </View>

      {/* Footer quick links */}
      <View style={{ marginTop: 20 }}>
        <Text style={{ color: '#BFD7EA', fontWeight: '700', marginBottom: 8 }}>
          Masih butuh bantuan?
        </Text>

        <View style={{ flexDirection: 'row', gap: 12 }}>
          <TouchableOpacity
            onPress={() => router.push('/pengaturan/bantuan')}
            activeOpacity={0.88}
            style={{
              flex: 1,
              backgroundColor: '#0F2433',
              padding: 12,
              borderRadius: 12,
              alignItems: 'center',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.02)',
            }}
          >
            <Text style={{ color: '#E6EEF6', fontWeight: '700' }}>
              Buka Pusat Bantuan
            </Text>
            <Text style={{ color: '#9FB3C8', marginTop: 6, fontSize: 12 }}>
              Laporkan masalah atau hubungi support
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/pengaturan/kebijakan-privasi')}
            activeOpacity={0.88}
            style={{
              flex: 1,
              backgroundColor: '#0F2433',
              padding: 12,
              borderRadius: 12,
              alignItems: 'center',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.02)',
            }}
          >
            <Text style={{ color: '#E6EEF6', fontWeight: '700' }}>
              Kebijakan Privasi
            </Text>
            <Text style={{ color: '#9FB3C8', marginTop: 6, fontSize: 12 }}>
              Cara kami menangani data Anda
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ height: 28 }} />
    </ScrollView>
  );
}
