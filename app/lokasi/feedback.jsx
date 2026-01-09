import Avatar from '@/components/Avatar';
import Pulse from '@/components/Pulse';
import { Divider } from '@/components/ui/divider';
import { Textarea, TextareaInput } from '@/components/ui/textarea';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Rating } from '@kolking/react-native-rating';
import LottieView from 'lottie-react-native';
import { BadgeCheck, Calendar } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { getDriverByID, getDriverHistory } from '../../lib/driver';
import { comments } from '../../lib/driverComments';
import { setDriverRating } from '../../lib/driverRating';
import { formatTanggal } from '../../utils/tanggal';

const shortWord = [
  {word: "Saya merasa nyaman"},
  {word: "Pengemudi ramah"},
  {word: "Pengemudi sopan"},
  {word: "Profesional"},
  {word: "Mobilnya bagus"},
  {word: "Mobil bersih dan nyaman"},
]

function isToday(dateStr) {
  const date = new Date(dateStr);
  const today = new Date();
  return (
    date.getDate() === today.getDate() &&
    date.getMonth() === today.getMonth() &&
    date.getFullYear() === today.getFullYear()
  );
}

export default function Feedback() {
  const router = useRouter();
  const { data } = useLocalSearchParams();

  const [driverID, setDriverID] = useState('');
  const [myID, setMyID] = useState('');
  const [fareAmount, setFareAmount] = useState(0);
  const [duration, setDuration] = useState('');
  const [distance, setDistance] = useState('');
  const [rating, setRating] = useState(3);
  const [tanggal, setTanggal] = useState('');
  const [comment, setComment] = useState('');
  const [short, setShort] = useState('');
  const [disabled, setDisabled] = useState(false);
  const lockRef = useRef(false);
  const [dataDriver, setDataDriver] = useState({})
  const [isError, setIsError] = useState(false);

  useEffect(()=> {
    const fetchData = async () => {
      if (!data) {
        setIsError(true);
        return;
      }
      let dataJSON = null;
      try {
        dataJSON = JSON.parse(data);
      } catch {}
      console.log(dataJSON)

      setFareAmount(Math.floor(Number(dataJSON?.fareAmount)).toLocaleString('id-ID'))
      setDuration(dataJSON?.duration);
      setDistance(dataJSON?.distance);
      setDriverID(dataJSON?.driverID);

      const resultFetch = await getDriverByID(dataJSON?.driverID);
      if (!resultFetch) {
        setIsError(true);
        return
      } 

      const semuaRiwayat = await getDriverHistory();
      let filtered = semuaRiwayat.filter(item => isToday(item.created_at));

      const perjalananSaatIni = filtered[filtered.length - 1]
      setMyID(perjalananSaatIni.customer_id ? perjalananSaatIni.customer_id : "");

      setTanggal(formatTanggal(perjalananSaatIni.created_at))
      setDataDriver({...perjalananSaatIni, ...resultFetch});

      console.log('my id: ', perjalananSaatIni.customer_id)
      return;
    } 
    fetchData();

  }, [isError])

  useEffect(() => {
    console.log('DEBUG SHORT:   ', short)

    if (!comment) {
      setComment(short);
      return;
    }
    const new_comment = comment + ", " + short;
    setComment(new_comment);

  }, [short])

  // fungsi untuk merubah rating
  const handleChangeRating = useCallback((value) => {
    setRating(value);
  });

  const handleReturned = async () => {
    if (lockRef.current) return;

    lockRef.current = true;
    setDisabled(true);

    try {
      await setDriverRating(driverID, rating);
      await comments(myID, driverID, comment);
      router.replace('/beranda_user/beranda');
    } catch (e) {
      lockRef.current = false;
      setDisabled(false);
      Alert.alert('Ada Kesalahan', e.message, [{text : 'Ok'}])
    }
  };

  const DriverInfoSkeleton = () => {
    return (
      <Pulse>
        <View className="px-4">

          {/* CARD DRIVER */}
          <View className="p-4 bg-background mt-10 rounded-xl">

            {/* Header */}
            <View className="flex-row justify-between items-center">
              <View className="flex-row items-center gap-3">
                <View className="w-[65px] h-[65px] rounded-full bg-gray-300" />

                <View className="gap-2">
                  <View className="w-32 h-5 bg-gray-300 rounded-md" />
                  <View className="w-40 h-4 bg-gray-300 rounded-md" />
                </View>
              </View>

              <View className="items-end gap-2">
                <View className="w-24 h-6 bg-gray-300 rounded-md" />
                <View className="w-20 h-4 bg-gray-300 rounded-md" />
              </View>
            </View>

            {/* Date */}
            <View className="flex-row items-center gap-2 mt-6">
              <View className="w-4 h-4 bg-gray-300 rounded-full" />
              <View className="w-40 h-4 bg-gray-300 rounded-md" />
            </View>

            {/* Divider */}
            <View className="h-[1px] bg-gray-300 mt-5" />

            {/* Route */}
            <View className="gap-4 mt-5">
              <View className="w-48 h-4 bg-gray-300 rounded-md" />
              <View className="w-56 h-4 bg-gray-300 rounded-md" />
            </View>
          </View>

          {/* RATING CARD */}
          <View className="mt-5 p-6 py-12 bg-gray-200 rounded-xl items-center gap-6">
            <View className="w-64 h-6 bg-gray-300 rounded-md" />

            <View className="flex-row gap-4 mt-4">
              {[1,2,3,4,5].map(i => (
                <View key={i} className="w-8 h-8 bg-gray-300 rounded-full" />
              ))}
            </View>

            <View className="w-56 h-4 bg-gray-300 rounded-md" />
          </View>

          {/* COMMENT CARD */}
          <View className="my-5 mb-16 p-4 bg-gray-200 rounded-xl gap-4">
            <View className="w-48 h-5 bg-gray-300 rounded-md" />

            <View className="w-full h-24 bg-gray-300 rounded-md" />

            <View className="flex-row flex-wrap gap-2 mt-2">
              {[1,2,3,4].map(i => (
                <View key={i} className="w-28 h-10 bg-gray-300 rounded-full" />
              ))}
            </View>
          </View>

        </View>
      </Pulse>
    )
  }
  
  const renderItem = () => {
    return (
      <View>
        <View style={{elevation: 1}} className='p-4 bg-background mt-10 rounded-xl border border-gray-200'>
          <View className='flex-row flex-nowrap justify-between items-center' style={{gap: 10}}>
            <View className="flex-row items-center gap-2 flex-nowrap">
              <Avatar size={65}/>
              <View>
                <Text className='font-semibold text-xl'>{dataDriver?.name}</Text>
                <Text className='font-light'>{dataDriver?.vehicle_brand} • {dataDriver?.vehicle_registration_number}</Text>
              </View>
            </View>

            <View className='items-end gap-2'>
              <Text className='font-bold text-2xl'>Rp. {fareAmount ?? '-'}</Text>
              <Text className='text-gray-500'> {duration ?? '-'} Mnt • {distance ?? '-'} Km</Text>
            </View>
          </View>

          <View className='gap-2 mt-7 flex-row items-center flex-nowrap'>
            <Calendar size={18} color={'#6b7280'}/>
            <Text className='text-gray-600'>
              Hari Ini, {tanggal}
            </Text>
          </View>

          <Divider className='bg-gray-300 mt-5'/>

          <View className='mt-5 flex-row items-center gap-2 p-4'>
            <BadgeCheck size={18} color={'#0ea5e9'}/>
            <Text className='text-gray-500'>Perjalanan aman, nyaman, dan penuh kepercayaan.</Text>
          </View>

        </View>

        {/* rating */}
        <View style={{elevation: 1, gap: 40}} className='mt-5 p-4 py-12 bg-background rounded-xl items-center'>
          <Text className='text-center font-semibold text-3xl'>Bagaimana perjalananmu?</Text>

          <Rating
            size={30}
            rating={rating}
            className='gap-10'
            onChange={handleChangeRating}
          />

          <Text className='font-light text-xl'>Ketuk untuk menilai pengalaman Anda</Text>
        </View>

        <View style={{elevation: 1, paddingTop: 25, paddingBottom: 25}} className='my-5 mb-16 p-4 bg-background rounded-xl'>
          <Text className='font-semibold text-lg'>Tinggalkan Komentar (Optional)</Text>

          <Textarea className='border p-2 border-gray-200 mt-4'>
            <TextareaInput 
              value={comment}
              maxLength={300}
              onChangeText={setComment}
              className='font-light text-lg' />
          </Textarea>

          <View className='mt-5 flex-row items-center gap-2' style={{flexWrap: 'wrap'}}>
            {shortWord.map((item, i) => (
              <Pressable
                key={i} 
                onPress={() => setShort(item.word)}
                style={{borderRadius: 20}}
                className='p-3 bg-gray-100 border border-gray-200'>
                <Text>{item.word}</Text>
              </Pressable>
            ))} 
          </View>
        </View>
        
      </View>
    )
  }

  return (
    <View className='flex-1'>

      {/* header */}
      <View
        style={{
          padding: 25,
          paddingInline: 15,
          elevation: 2 // hanya support android
        }}
        className='flex-row items-center justify-center bg-card'>
        <Text className='font-semibold' style={{fontSize: 26}}>Ulasan</Text>
        {/* <EllipsisVertical size={25}/> */}
      </View>

    {Object.keys(dataDriver).length !== 0 ? (
      <>
        {/* information driver */}
          <FlatList
            className='px-4'
            showsVerticalScrollIndicator={false}
            style={{height: 760, marginTop: 2}}
            data={[{message: 'ok'}]}
            renderItem={renderItem}
          />
          <View
            className='bottom-12 w-full p-4 mx-auto items-center'
          >
            <Pressable
              disabled={disabled}
              onPress={handleReturned}
              className='w-full p-4 items-center rounded-md border border-gray-100'
              style={{
                position: 'absolute',
                backgroundColor: disabled ? '#9ca3af' : '#4ade80'
              }}
            >
              <Text className='text-white text-xl'>
                {disabled ? 'Mengirim...' : 'Kirim Ulasan'}
              </Text>
            </Pressable>

          </View>
      </>
    ) : (
      <>
        {isError ? (
          <View className='flex-1 py-10 items-center bg-background'>
            <Text className='text-3xl font-light'>Ada masalah jaringan :{"("}</Text>
            <LottieView 
              source={require('@/assets/lottie/Network.json')}
              autoPlay
              loop
              style={{ width: 300, height: 300 }}
            />
            <View style={{borderRadius: 10}} className='bg-sky-500 p-4'>
              <Pressable onPress={() => setIsError(false)}>
                <Text className='text-white text-xl'>Refresh</Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <DriverInfoSkeleton />
        )}
      </>
    )}

      
    </View>
  )
}