import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import {
  ChevronRight,
  Edit,
  FileText,
  HelpCircle,
  Info,
  LogOut,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Alert, Image, Text, TouchableOpacity, View } from 'react-native';
import HeaderWithBack from '../../components/HeaderWithBack';
import { logout } from '../../lib/keluarAkun';
import { openWeb } from '../../utils/openWebsite';

export default function User() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [fullname, setFullname] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [profileImage, setProfileImage] = useState('');

  useEffect(() => {
    (async() => {
      const user = await AsyncStorage.getItem('user');
      const user_storage = JSON.parse(user);
    
      const user_ = user_storage ?? user_storage?.user_metadata;
      if (user_) setLoading(false);
    
      const fullname_ = user_?.fullname || 'Pengguna';
      const email_ = user_?.email || 'belum@diisi';
      const phone_ = user_?.phone || '';
      const profileImage_ = user_?.img
        ? { uri: user_.img } // kalau ada URL dari user
        : require('../../assets/orang.png'); // fallback ke asset lokal

      setFullname(fullname_);
      setEmail(email_);
      setProfileImage(profileImage_);
      setPhone(phone_.replace('+62', ''))

    })()
  }, [])

  const handleLogout = async () => {
    Alert.alert('Konfirmasi', 'Anda yakin ingin keluar?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Keluar',
        style: 'destructive',
        onPress: async () => {
          try {
            await AsyncStorage.removeItem('user');
            await logout();
          } catch (e) {
            console.warn('logout error', e);
            Alert.alert('Gagal', 'Terjadi kesalahan saat keluar.');
          }
        },
      },
    ]);
  };

  const items = [
    {
      id: 'terms',
      name: 'Syarat dan Ketentuan',
      icon: FileText,
      color: '#9ca3af',
      onPress: () => openWeb('https://adebgs.online/terms'),
    },
    {
      id: 'privacy',
      name: 'Kebijakan Privasi',
      icon: Info,
      color: '#9ca3af',
      onPress: () => openWeb('https://adebgs.online/privacy'),
    },
    {
      id: 'help',
      name: 'Bantuan dan Dukungan',
      icon: HelpCircle,
      color: '#9ca3af',
      onPress: () => router.push('/pengaturan/bantuan'),
    },
    {
      id: 'logout',
      name: 'Keluar',
      icon: LogOut,
      color: '#FF6B6B',
      onPress: handleLogout,
    },
  ];

  if (loading) {
    return (
      <View className="flex-1 bg-background items-center justify-center">
        <Text className="text-3xl font-bold text-white">loading..</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      {console.log(profileImage)}
      <HeaderWithBack title="Akun" subtitle="Profil dan pengaturan" />

      <View className="px-6 pt-6">
        {/* Profile header */}
        <View
          className="flex-row items-center justify-between bg-card rounded-2xl p-5"
          style={{
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.03)',
          }}
        >
          <View className="flex-row items-center gap-4">
            <Image
              source={profileImage}
              className="w-20 h-20 rounded-full"
              style={{objectFit: 'cover'}}
              accessibilityLabel="Foto profil"
            />
            <View style={{ flexShrink: 1 }}>
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={{
                  fontSize: 20,
                  fontWeight: '800',
                }}
              >
                {fullname}
              </Text>
              <Text className="text-gray-500" style={{ marginTop: 4 }}>
                {email}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => router.push({
              pathname: '/pengaturan/edit',
              params: {data: JSON.stringify({name: fullname, img: profileImage, phone: phone})}
            })}
            accessibilityRole="button"
            accessibilityLabel="Edit profil"
            activeOpacity={0.8}
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              backgroundColor: 'rgba(255,255,255,0.03)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Edit color="#9ca3af" />
          </TouchableOpacity>
        </View>

        {/* Menu */}
        <View className="mt-6 space-y-3">
          {items.map((item) => {
            const Icon = item.icon;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={item.onPress}
                activeOpacity={0.86}
                accessibilityRole="button"
                accessibilityLabel={item.name}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 16,
                  marginTop: 6,
                  borderRadius: 12,
                  backgroundColor: 'rgba(0,0,0,0.02)',
                  borderWidth: 1,
                  borderColor: 'rgba(0,0,0,0.03)',
                }}
              >
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <View
                    style={{
                      width: 48,
                      height: 48,
                      borderRadius: 12,
                      backgroundColor:
                        item.color === '#FF6B6B'
                          ? 'rgba(255,107,107,0.12)'
                          : 'rgba(255,255,255,0.02)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon color={item.color} />
                  </View>

                  <Text
                    style={{
                      fontSize: 16,
                      fontWeight: '700',
                    }}
                  >
                    {item.name}
                  </Text>
                </View>

                <ChevronRight color={item.color} />
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}
