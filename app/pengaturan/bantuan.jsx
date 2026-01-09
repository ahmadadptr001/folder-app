import { useRouter } from 'expo-router';
import { useState, useMemo } from 'react';
import {
  Alert,
  Linking,
  ScrollView,
  Text,
  TextInput,
  Pressable,
  View,
  StyleSheet,
  Keyboard,
} from 'react-native';
import {
  Mail,
  Phone,
  Search,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  X,
} from 'lucide-react-native';
import HeaderWithBack from '../../components/HeaderWithBack';

const SUPPORT_EMAIL = 'support@contohapp.id';
const SUPPORT_PHONE = '+6281234567890';

const FAQS = [
  { id: 'q1', q: 'Mengapa peta tidak muncul?', a: 'Periksa izin lokasi...' },
  { id: 'q2', q: 'Bagaimana cara membagikan lokasi saya?', a: 'Buka fitur...' },
  // dst...
];

function IconButton({ onPress, Icon, label, variant = 'neutral' }) {
  const colors = {
    neutral: { bg: '#F3F4F6', color: '#374151' },
    primary: { bg: '#10B98120', color: '#10B981' },
    danger: { bg: '#EF444420', color: '#EF4444' },
  };
  const { bg, color } = colors[variant];
  return (
    <Pressable
      onPress={onPress}
      style={[styles.iconButton, { backgroundColor: bg }]}
      accessibilityLabel={label}
    >
      <Icon color={color} size={22} />
    </Pressable>
  );
}

function AccordionItem({ item, query }) {
  const [open, setOpen] = useState(false);
  const matches = useMemo(() => {
    if (!query) return true;
    const q = query.toLowerCase();
    return item.q.toLowerCase().includes(q) || item.a.toLowerCase().includes(q);
  }, [item, query]);

  if (!matches) return null;

  return (
    <View style={styles.card}>
      <Pressable
        onPress={() => setOpen((s) => !s)}
        style={styles.accordionHeader}
      >
        <Text style={styles.accordionTitle}>{item.q}</Text>
        {open ? <ChevronUp color="#6B7280" /> : <ChevronDown color="#6B7280" />}
      </Pressable>
      {open && <Text style={styles.accordionBody}>{item.a}</Text>}
    </View>
  );
}

export default function Bantuan() {
  const router = useRouter();
  const [reportText, setReportText] = useState('');
  const [query, setQuery] = useState('');

  const filteredCount = useMemo(() => {
    if (!query) return FAQS.length;
    const q = query.toLowerCase();
    return FAQS.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q)
    ).length;
  }, [query]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ padding: 16 }}>
      <HeaderWithBack title="Pusat Bantuan" subtitle="Kami siap membantu Anda" />

      {/* Quick Actions */}
      <View style={styles.rowCenter}>
        <IconButton
          onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
          Icon={Mail}
          label="Email"
          variant="primary"
        />
        <IconButton
          onPress={() => Linking.openURL(`tel:${SUPPORT_PHONE}`)}
          Icon={Phone}
          label="Telepon"
          variant="primary"
        />
        <IconButton
          onPress={() => {}}
          Icon={AlertTriangle}
          label="Laporkan"
          variant="danger"
        />
      </View>

      {/* Search */}
      <View style={styles.searchBar}>
        <Search color="#6B7280" size={18} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Cari pertanyaan..."
          placeholderTextColor="#9CA3AF"
          style={styles.searchInput}
        />
        {query ? (
          <Pressable onPress={() => setQuery('')}>
            <X color="#6B7280" size={18} />
          </Pressable>
        ) : null}
      </View>
      <Text style={styles.resultText}>{filteredCount} hasil</Text>

      {/* FAQ */}
      <Text style={styles.sectionTitle}>Pertanyaan Umum</Text>
      {FAQS.map((f) => (
        <AccordionItem key={f.id} item={f} query={query} />
      ))}

      {/* Report Form */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Laporkan Masalah</Text>
        <TextInput
          value={reportText}
          onChangeText={setReportText}
          placeholder="Tuliskan masalah Anda..."
          placeholderTextColor="#9CA3AF"
          multiline
          style={styles.textArea}
        />
        <View style={styles.rowBetween}>
          <Pressable style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>Kirim</Text>
          </Pressable>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() => setReportText('')}
          >
            <Text style={styles.secondaryBtnText}>Bersihkan</Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },

  // Icon row
  rowCenter: { 
    flexDirection: 'row', 
    justifyContent: 'center', 
    marginVertical: 12 
  },
  iconButton: {
    width: 56, height: 56, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
    marginHorizontal: 6,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 4,
    elevation: 2,
  },

  // Search
  searchBar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#FFFFFF', borderRadius: 12,
    paddingHorizontal: 12, paddingVertical: 8,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4,
    marginTop: 16,
  },
  searchInput: { 
    flex: 1, marginLeft: 8, 
    color: '#111827', fontSize: 15 
  },
  resultText: { 
    color: '#6B7280', fontSize: 13, marginTop: 6 
  },

  // Section
  sectionTitle: { 
    fontWeight: '700', fontSize: 16, 
    color: '#111827', marginVertical: 12 
  },

  // Card
  card: {
    backgroundColor: '#FFFFFF', borderRadius: 12, padding: 14,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4,
    elevation: 2, marginBottom: 16,
  },

  // Accordion
  accordionHeader: { 
    flexDirection: 'row', justifyContent: 'space-between', 
    alignItems: 'center' 
  },
  accordionTitle: { 
    fontWeight: '600', fontSize: 15, color: '#111827' 
  },
  accordionBody: { 
    marginTop: 8, color: '#374151', lineHeight: 20 
  },

  // TextArea
  textArea: {
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    padding: 12,
    color: '#111827',
    minHeight: 100,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 12,
  },

  // Buttons
  rowBetween: { 
    flexDirection: 'row', justifyContent: 'space-between', marginTop: 12 
  },
  primaryBtn: {
    paddingVertical: 10, paddingHorizontal: 16,
    backgroundColor: '#10B981',
    borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
    minWidth: 120,
  },
  primaryBtnText: { 
    color: '#FFFFFF', fontWeight: '700' 
  },
  secondaryBtn: {
    paddingVertical: 10, paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    alignItems: 'center', justifyContent: 'center',
    minWidth: 100,
  },
  secondaryBtnText: { 
    color: '#374151', fontWeight: '600' 
  },
});
