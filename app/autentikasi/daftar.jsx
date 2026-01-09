import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Dimensions,
  Image,
  Pressable,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from '../../config/supabase';
import { signUpWithOTP } from '../../lib/daftarDenganOTP';
import { OtpVerification } from '../../lib/verifikasiOTP';
import jenisError from '../../utils/jenisError';

const { width, height } = Dimensions.get('window');

export default function Daftar() {
  const page = useRouter();

  /* ================= STATE & LOGIC (TIDAK DIUBAH) ================= */
  const [loading, setLoading] = useState(false);
  const [visibleModal, setVisibleModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassowrd, setShowConfirmPassword] = useState(false);
  const [fullname, setFullname] = useState('');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState('');
  const [image, setImage] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');

  const pickImage = async () => {
    const permissionResult =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert(
        'Permission required',
        'Permission to access the media library is required.'
      );
      return;
    }

    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      aspect: [4, 4],
      quality: 1,
    });

    if (!result.canceled) {
      setImage(result.assets[0].uri);
    }
  };

  const validatePhoneOnChange = (text) => {
    const sanitized = text.replace(/[^0-9]/g, '');

    if (sanitized.startsWith('08')) {
      setPhone(
        'Nomor tidak boleh diawali dengan 0. Masukkan angka mulai dari 8.'
      );
      return;
    }

    if (sanitized.startsWith('8') || sanitized === '') {
      setPhoneError('');
    }

    setPhone(sanitized);
  };

  const handleRegister = async () => {
    if (
      fullname.trim() === '' ||
      phone.trim() === '' ||
      email.trim() === '' ||
      password.trim() === '' ||
      confirmPassword.trim() === ''
    ) {
      Alert.alert('Ada kesalahan!', 'Tidak boleh ada data yang kosong.', [
        { text: 'Ok' },
      ]);
      return;
    }

    if (phone.startsWith('08')) {
      Alert.alert(
        'Format salah',
        'Nomor tidak boleh diawali dengan 0. Masukkan angka mulai dari 8.'
      );
      return;
    }

    if (!phone.startsWith('8')) {
      Alert.alert(
        'Format salah',
        'Masukkan nomor tanpa 0 di depan, mulai dari 8 (contoh: 8123456789).'
      );
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Ada kesalahan!', 'Password tidak sama', [{ text: 'Ok' }]);
      return;
    }

    if (loading) return;
    setLoading(true);

    let imageUrl = null;
    try {
      if (image) {
        const extGuess = 'jpeg';
        const contentType = 'image/jpeg';

        const fileName = `avatar-${phone}.${extGuess}`; // <-- hanya fileName

        // ambil file dari device
        const response = await fetch(image);
        if (!response.ok) throw new Error('Gagal mengambil file dari device');

        // prefer arrayBuffer, fallback ke blob jika tersedia
        let uploadBody;
        // console.log('response: ',response)
        if (response.arrayBuffer) {
          const arrayBuffer = await response.arrayBuffer();
          uploadBody = new Uint8Array(arrayBuffer);
        } else if (response.blob) {
          uploadBody = await response.blob();
        } else {
          throw new Error(
            'Runtime tidak mendukung arrayBuffer atau blob untuk file upload'
          );
        }

        // upload ke bucket avatars (pastikan bucket ada)
        const { data, error } = await supabase.storage
          .from('avatars')
          .upload(fileName, uploadBody, { contentType, upsert: true });

        if (error) {
          console.log('Supabase upload error object:', error);
          throw error;
        }
        console.log('Upload success data:', data);

        // ambil public url
        const { data: publicUrlData, error: urlError } = supabase.storage
          .from('avatars')
          .getPublicUrl(fileName);

        if (urlError) {
          console.log('getPublicUrl error:', urlError);
          throw urlError;
        }
        imageUrl = publicUrlData.publicUrl;
      }
    } catch (err) {
      console.log('Upload error full:', err);
      Alert.alert('Gagal unggah gambar', err?.message || JSON.stringify(err));
      setLoading(false);
      return;
    }

    const phoneWithCountry = `+62${phone}`;

    const payload = {
      email,
      password,
      options: {
        data: {
          fullname,
          phone: phoneWithCountry,
          img: imageUrl,
        },
      },
    };

    try {
      const result_regis = await signUpWithOTP(payload);
      const result_message = jenisError[result_regis?.message];
      const result_message_name = jenisError[result_regis?.name];

      if (result_message || result_message_name) {
        Alert.alert(
          'Ada Kesalahan!',
          result_message ? result_message : result_message_name,
          [{ text: 'Ok' }]
        );
        setLoading(false);
        return;
      }

      Alert.alert('Berhasil!', 'Akun telah ditambahkan!', [
        {
          text: 'Ok',
          onPress: () => {
            page.push({
              pathname: '/beranda_user/beranda',
              params: { email: payload.email },
            });
          },
        },
      ]);

      // setVisibleModal(true);
    } catch (err) {
    } finally {
      setLoading(false);
    }
  };

  const handleOTPRegister = async () => {
    if (otp.length < 6) {
      Alert.alert('Kode OTP belum lengkap', 'Masukkan 6 digit kode OTP.');
      return;
    }

    const result_verify = await OtpVerification({ email, token: otp });

    if (result_verify?.message) {
      const result_message =
        jenisError[result_verify.message] || result_verify.message;
      Alert.alert('Verifikasi gagal', result_message, [{ text: 'Ok' }]);
    } else {
      Alert.alert('Berhasil', 'Akun terverifikasi!', [
        {
          text: 'Ok',
          onPress: () => {
            setVisibleModal(false);
            page.push('/beranda_user');
          },
        },
      ]);
    }
  };

  /* ================= UI ================= */
  return (
    <View className="flex-1 bg-white">
      {/* ===== DECORATIVE CIRCLES (SESUI GAMBAR) ===== */}
      <View
        style={{
          position: 'absolute',
          width: width * 0.9,
          height: width * 0.9,
          borderRadius: width,
          backgroundColor: '#065f46',
          top: -width * 0.35,
          left: -width * 0.2,
        }}
      />

      <View
        style={{
          position: 'absolute',
          width: width * 0.55,
          height: width * 0.55,
          borderRadius: width,
          // backgroundColor  nb: '#065f46',
          bottom: -width * 0.15,
          right: -width * 0.2,
        }}
      />

      {/* ===== HEADER ===== */}
      <View className="px-6 pt-14">
        <Pressable
          onPress={() => page.back()}
          className="w-10 h-10 items-center justify-center"
        >
          <Ionicons name="chevron-back" size={28} color="white" />
        </Pressable>

        <Text className="text-white text-[42px] font-extrabold mt-6">
          Daftar
        </Text>
        <Text className="text-white text-[42px] font-extrabold leading-[46px]">
          Sekarang
        </Text>
      </View>

      {/* ===== FORM ===== */}
      <View className="flex-1 justify-center px-6 mt-0">
        {/* Avatar */}
        <View className="items-center mb-8">
          <View className="relative">
            <View
              style={{ borderColor: '#34d399' }}
              className="w-28 h-28 rounded-full bg-gray-50 border-2 items-center justify-center overflow-hidden"
            >
              {image ? (
                <Image source={{ uri: image }} className="w-full h-full" />
              ) : (
                <Ionicons name="person" size={44} color="#86EFAC" />
              )}
            </View>

            <Pressable
              onPress={pickImage}
              className="absolute bottom-0 right-0 bg-gray-500 p-2 rounded-full"
            >
              <Ionicons name="camera" size={16} color="white" />
            </Pressable>
          </View>

          <Text className="text-lg text-gray-400 mt-2">
            Foto profil (opsional)
          </Text>
        </View>

        {/* Input Nama */}
        <Input
          icon="person-outline"
          placeholder="Nama Lengkap"
          value={fullname}
          onChangeText={setFullname}
        />

        {/* Phone */}
        <View className="mb-4 flex-row items-center bg-gray-50 border border-emerald-200 rounded-2xl px-4">
          <Text className="text-lg text-emerald-900 mr-2">+62</Text>
          <TextInput
            className="flex-1 h-[53px] text-lg text-emerald-900"
            placeholder="8123456789"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={validatePhoneOnChange}
          />
        </View>

        {/* Email */}
        <Input
          icon="mail-outline"
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
        />

        {/* Password */}
        <PasswordInput
          value={password}
          setValue={setPassword}
          show={showPassword}
          setShow={setShowPassword}
          placeholder="Password"
        />

        {/* Confirm Password */}
        <PasswordInput
          value={confirmPassword}
          setValue={setConfirmPassword}
          show={showConfirmPassowrd}
          setShow={setShowConfirmPassword}
          placeholder="Konfirmasi Password"
        />

        {/* Button */}
        <Pressable
          onPress={handleRegister}
          className="bg-emerald-500 h-[54px] rounded-xl justify-center items-center mt-2"
        >
          <Text className="text-white font-semibold text-lg">
            {loading ? 'Dalam proses...' : 'Daftar'}
          </Text>
        </Pressable>

        {/* Login */}
        <Pressable
          onPress={() => page.push('/autentikasi/masuk')}
          className="mt-4"
        >
          <Text className="text-center text-gray-900 text-lg">
            Sudah punya akun?{' '}
            <Text className="text-emerald-600 font-semibold text-lg">
              Masuk
            </Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/* ===== REUSABLE INPUT ===== */
function Input({ icon, ...props }) {
  return (
    <View className="mb-4 flex-row items-center bg-gray-50 border border-emerald-200 rounded-2xl px-4">
      <Ionicons name={icon} size={20} color="#065F46" />
      <TextInput
        className="flex-1 h-[53px] text-lg ml-2 text-emerald-900"
        {...props}
      />
    </View>
  );
}

function PasswordInput({ value, setValue, show, setShow, placeholder }) {
  return (
    <View className="mb-4 flex-row items-center bg-gray-50 border border-emerald-200 rounded-2xl px-4">
      <Ionicons name="lock-closed-outline" size={20} color="#065F46" />
      <TextInput
        className="flex-1 h-[53px] text-lg ml-2 text-emerald-900"
        placeholder={placeholder}
        secureTextEntry={!show}
        value={value}
        onChangeText={setValue}
      />
      <Pressable onPress={() => setShow(!show)}>
        <Ionicons name={show ? 'eye-off' : 'eye'} size={20} color="#065F46" />
      </Pressable>
    </View>
  );
}
