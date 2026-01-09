import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { useKeepAwake } from 'expo-keep-awake';
import { useRouter } from 'expo-router';
import LottieView from 'lottie-react-native';
import { ArrowRightCircle } from 'lucide-react-native';
import { useEffect } from 'react';
import { Image, Text, TouchableOpacity, View } from 'react-native';

export default function Homepage() {
  useKeepAwake();
  const page = useRouter();


  const handle_login_check = async () => {
    page.push('/landing/onboarding');
  };

  useEffect(() => {
    const checkSession = async () => {
        await FileSystem.deleteAsync(
          FileSystem.cacheDirectory,
          { idempotent: true }
        );
        const user = await AsyncStorage.getItem('user');
        console.log('user log: ', user)

        // jeda waktu agar animasi dapat ditampilkan sempurnah
        setTimeout(() => {
          if (user) {
            page.replace('/beranda_user/beranda'); // session ada
            return;
          } else {
            page.replace('/landing/onboarding')
          }
        }, 10000);

        return;
    };
    checkSession();
  }, []);

  return (
    <View className="bg-background flex-1 justify-center items-center">
      <LottieView source={require('@/assets/lottie/Carpool.json')} autoPlay loop style={{width: 330, height: 330}}/>
      {/* <Image source={require('../assets/car.png')} className="w-80 " resizeMode="contain" /> */}
      <Image source={require('../assets/text.png')} className="mb-4 w-80 h-20" style={{marginTop: -50}} resizeMode="contain" />
      <Text className="mb-16 -mt-3 text-lg font-semibold text-foreground">
        Hemat Energi, Hemat Biaya
      </Text>
      {/* <TouchableOpacity
        onPress={handle_login_check}
        className="flex-row rounded-xl bg-primary py-4 w-full max-w-[17rem] justify-center flex items-center gap-1"
      >
        <Text className=" text-2xl font-semibold text-white">Mulai</Text>
        <Text>
          <ArrowRightCircle color={'white'} />
        </Text>
      </TouchableOpacity> */}
    </View>
  );
}
