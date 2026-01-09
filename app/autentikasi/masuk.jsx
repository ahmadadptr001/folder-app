import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Key } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View, StyleSheet, Dimensions } from 'react-native';
import { signInWithPassword } from '../../lib/loginDenganPassword';
import { comparePW } from '../../utils/compare';
import jenisError from '../../utils/jenisError';

export default function Masuk() {
  const page = useRouter();
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async () => {
    const data = { email, password };

    if (loading) {
      console.log('Tidak dapat melakukan aksi saat ini..');
      return;
    }

    setLoading(true);
    const result_login = await signInWithPassword(data);
    const result_message = jenisError[result_login?.message] || result_login?.message;

    if (result_message) {
      Alert.alert('Ada kesalahan', result_message, [{ text: 'Ok' }]);
      setLoading(false)
      return;
    }

    if (result_login === undefined) {
      setLoading(false)
      return;
    }

    // logika has password
    const result = comparePW(result_login?.password, password);
    if (result) {
      page.push({
        pathname: '/beranda_user/beranda',
        params: {email : data?.email}
      })
    } else {
      Alert.alert('Ada kesalahan', 'Email atau password yang anda masukkan salah', [{ text: 'Ok' }]);
    }
    setLoading(false);
  };

  return (
    <View style={styles.container}>
      {/* Decorative circles */}
      <View style={styles.topCircle} />
      <View style={styles.topCircleAccent} />
      <View style={styles.bottomCircle} />
      <View style={styles.bottomSmallCircle} />

      {/* Content */}
      <View style={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Login</Text>
          <Text style={styles.subtitle}>
            Segera masuk ke akun anda dan nikmati perjalanan yang cepat dan menyenangkan
          </Text>
        </View>

        <View style={styles.inputWrap}>
          <Ionicons name="mail-outline" size={20} color={styles.icon.color} />
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#6b7280"
            value={email}
            maxLength={30}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </View>

        <View style={[styles.inputWrap, { marginBottom: 6 }]}>
          <Ionicons name="lock-closed-outline" size={20} color={styles.icon.color} />
          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="#6b7280"
            value={password}
            maxLength={30}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
          />
          <Pressable onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
            <Ionicons
              name={showPassword ? 'eye-off' : 'eye'}
              size={20}
              color={styles.icon.color}
            />
          </Pressable>
        </View>

        <Pressable
          onPress={() => page.push('/autentikasi/lupa')}
          style={styles.forgotRow}
        >
          <Text style={styles.forgotText}>Lupa Password</Text>
          <Key size={15} color={styles.keyIcon.color}/>
        </Pressable>

        <Pressable
          onPress={handleLogin}
          style={[
            styles.button,
            loading ? styles.buttonDisabled : styles.buttonEnabled,
          ]}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {loading ? 'Sedang Masuk...' : 'Masuk'}
          </Text>
        </Pressable>

        <Pressable onPress={() => page.push('/autentikasi/daftar')}>
          <Text style={styles.signupText}>
            Belum punya akun?{' '}
            <Text style={styles.signupLink}>Daftar</Text>
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/* Styles: decorative circles + light green theme */
const { width, height } = Dimensions.get('window');
const topDiameter = Math.round(width * 0.72);
const bottomDiameter = Math.round(width * 0.68);
const smallDiameter = 64;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7FFFA', // very light green
    position: 'relative',
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  content: {
    // center content and limit width on wide screens
    alignSelf: 'stretch',
    maxWidth: 560,
    alignSelf: 'center',
  },

  /* Header */
  header: {
    marginBottom: 40,
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: '#064e3b', // dark-emerald
    fontSize: 46,
    fontWeight: '800',
    marginBottom: 6,
  },
  subtitle: {
    color: '#064e3b',
    textAlign: 'center',
    fontSize: 15.5,
    lineHeight: 20,
  },

  /* Inputs */
  inputWrap: {
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6,78,59,0.06)', // very light green tint
    borderColor: 'rgba(16,185,129,0.18)',
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 53,
  },
  icon: {
    color: '#064e3b',
  },
  input: {
    flex: 1,
    color: '#064e3b',
    fontSize: 18,
    marginLeft: 8,
    height: '100%',
  },
  eyeBtn: {
    padding: 6,
  },

  forgotRow: {
    marginBottom: 18,
    paddingHorizontal: 4,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  forgotText: {
    textDecorationLine: 'underline',
    color: '#0ea5a0', // teal-ish green link
    fontSize: 14,
    marginStart: 'auto'
  },
  keyIcon: {
    color: '#10B981',
  },

  /* Button */
  button: {
    height: 53,
    marginBottom: 12,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  buttonEnabled: {
    backgroundColor: '#10B981', // emerald-500
  },
  buttonDisabled: {
    backgroundColor: '#86efac', // lighter green when disabled
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '600',
  },

  signupText: {
    textAlign: 'center',
    color: '#6b7280',
    fontSize: 16,
  },
  signupLink: {
    color: '#059669',
    fontWeight: '700',
  },

  /* Decorative circles (absolute) */
  topCircle: {
    position: 'absolute',
    width: topDiameter,
    height: topDiameter,
    right: -topDiameter * 0.18,
    top: -topDiameter * 0.28,
    borderRadius: topDiameter / 2,
    backgroundColor: '#34D399', // lighter green
    opacity: 1,
  },
  topCircleAccent: {
    position: 'absolute',
    width: Math.round(topDiameter * 0.55),
    height: Math.round(topDiameter * 0.55),
    right: -Math.round(topDiameter * 0.1),
    top: -Math.round(topDiameter * 0.18),
    borderRadius: Math.round(topDiameter * 0.55) / 2,
    backgroundColor: '#065f46', // dark green accent overlapping
  },
  bottomCircle: {
    position: 'absolute',
    width: bottomDiameter,
    height: bottomDiameter,
    left: -bottomDiameter * 0.28,
    bottom: -bottomDiameter * 0.18,
    borderRadius: bottomDiameter / 2,
    backgroundColor: '#065f46',
  },
  bottomSmallCircle: {
    position: 'absolute',
    width: smallDiameter,
    height: smallDiameter,
    left: width * 0.55,
    bottom: smallDiameter * 0.6,
    borderRadius: smallDiameter / 2,
    backgroundColor: '#0f5132',
  },
});
