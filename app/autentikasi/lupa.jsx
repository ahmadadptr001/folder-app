import { useRouter } from "expo-router";
import { Asterisk, ChevronLeft, Send } from "lucide-react-native";
import { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";

export default function Lupa() {
  const page = useRouter();
  const [email, setEmail] = useState('')

  const handleConfirm = () => {
    if (email.length <= 3 || !email.toLowerCase().includes('@')) {
      Alert.alert("Ada Kesalahan!", 'Email yang anda masukkan tidak valid!', [{text: 'Ok'}])
      return;
    }


    page.push({
      pathname: '/autentikasi/verifikasi',
      params: { email }
    })
  }
  return (
    <View style={{flex: 1}}>

      {/* header */}
      <View className='px-2 pt-6 flex-row gap-1'> 
        <Pressable onPress={() => page.back()}>
          <ChevronLeft size={50} strokeWidth={1} style={{color: '#6b7280'}}/>
        </Pressable>
        <View>
          <Text className='font-light text-6xl text-gray-500'>Lupa</Text>
          <Text className='font-light text-6xl text-gray-500'>Password</Text>
        </View>
      </View>

      {/* input email */}
      <View className='px-8 mt-20'>
        <Text className='font-light text-xl'>Masukkan email Akun:</Text>
        <View className='flex-row items-center justify-between gap-1 w-full border border-gray-300 rounded-md mt-4 text-foreground h-[50px] px-5 text-lg'>
          <TextInput
            value={email}
            onChangeText={setEmail}
            className="font-light"
            placeholder="contoh@gmail.com"
            placeholderTextColor="#6b7280"
          />
          <Pressable onPress={handleConfirm}>
            <Send color={'#6b7280'} size={20}/>
          </Pressable>
        </View>
      </View>

      <View className='px-8' style={{marginTop: 40}}>
        <View className='flex-row'>
          <Asterisk size={10} color={'blue'}/>
          <Text>Catatan: </Text>
        </View>
        <View className='flex-row items-center gap-1' style={{paddingLeft: 12, marginTop: 5, flexWrap: 'wrap'}}>
          <Text className='text-gray-500'>Tekan tombol lanjutkan</Text>
          <View className='p-3 rounded-lg bg-gray-200'>
            <Send size={10}/>
          </View>
          <Text className='text-gray-500'>dan verifikasi kode otp yang dikirim ke email Anda.</Text>
        </View>
      </View>
    </View>
  )
}