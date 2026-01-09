import { useLocalSearchParams, useRouter } from "expo-router";
import { ChevronLeft } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Alert, Image, Modal, Pressable, Text, View } from "react-native";
import { OtpInput } from "react-native-otp-entry";
import { checkOTP, sendOTP } from "../../lib/otps";

export default function Verifikasi() {
  const page = useRouter();
  const { email } = useLocalSearchParams();
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false)
  const ref = useRef();

  // useEffect(() => {
  //   (async() => {
  //     const result = await sendOTP(email);
  //     console.log('email: ', result)
  //     if (result?.status === 200 ) {
  //       Alert.alert('Pemberitahuan!', 'Kode OTP telah dikirim ke email Anda!', [{text: 'Ok'}]);
  //       return
  //     }
  //     Alert.alert('Ada kesalahan!', result?.message ? result.message : 'Input ulang email yang valid!', [{text: 'Ok'}])
  //     return;
  //   })()
  // }, [])

  const handleFilled = async () => {
    setLoading(true);
    const result = await checkOTP(otp, email);
    if (!result) {
      Alert.alert('Verifikasi Gagal!', 'Kode OTP tidak valid!', [{text: 'Ok'}])
      ref?.current.clear()
      setOtp('')
      setLoading(false);
      return;
    }
    Alert.alert('Verifikasi Berhasil!', 'Kode OTP berhasil diverifikasi!', [{text: 'Atur Password'}])
    ref?.current.clear()
    setOtp('')
    return;
  }

  const handleReSendOTP = async () => {
    const result = await sendOTP(email);
    console.log('email: ', result)
    if (result?.status === 200 ) {
      Alert.alert('Pemberitahuan!', 'Kode OTP telah dikirim ke email Anda!', [{text: 'Ok'}]);
      return
    }
    Alert.alert('Ada kesalahan!', result?.message ? result.message : 'Input ulang email yang valid!', [{text: 'Ok'}])
    return;
  }

  return (
    <>
      <View className='px-2 pt-6 flex-row gap-1'> 
        <Pressable onPress={() => page.back()}>
          <ChevronLeft size={50} strokeWidth={1} style={{color: '#6b7280'}}/>
        </Pressable>
        <View>
          <Text className='font-light text-6xl text-gray-500'>Verifikasi</Text>
          <Text className='font-light text-6xl text-gray-500'>Kode OTP</Text>
        </View>
      </View>

      <View className='flex-1 gap-3 items-center mt-24'>
        <Text className='text-2xl mb-8 font-light'>Masukkan kode otp:</Text>
        <View className='px-10'>
          <OtpInput
            ref={ref}
            numberOfDigits={6}
            focusColor="green"
            autoFocus={true}
            hideStick={true}
            placeholder="0"
            blurOnFilled={true}
            disabled={false}
            type="numeric"
            value={otp}
            secureTextEntry={false}
            focusStickBlinkingDuration={500}
            onTextChange={(text) => setOtp(text)}
            onFilled={handleFilled}
          />
        </View>
        <View className='mt-4'>
          <Pressable
            onPress={handleReSendOTP}
          >
            <Text className='underline text-sky-500'>Kirim ulang kode otp</Text>
          </Pressable>
        </View>
      </View>

      <Modal
        style={{flex: 1}}
        visible={loading}
        transparent={true}
        animationType="fade"
      >
        <View className='flex-1 bg-black/40 justify-center items-center'>
          <Image source={require('../../assets/loading.gif')} width={50} height={50} />
        </View>
      </Modal>
    </>
  )
}