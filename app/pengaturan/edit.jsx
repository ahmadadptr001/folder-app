import Avatar from '@/components/Avatar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from "expo-router";
import _ from 'loadsh';
import { useEffect, useState } from "react";
import { Alert, Image, Modal, Pressable, Text, TextInput, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from '../../config/supabase';
import * as FileSystem from 'expo-file-system/legacy';

export default function EditProfileScreen() {
  const page = useRouter();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const { data } = useLocalSearchParams();
  const dataParse = JSON.parse(data);

  const [username, setUsername] = useState(dataParse?.name);
  const [profilePhoto, setProfilePhoto] = useState(
    dataParse?.img.uri
  );

  useEffect(() => {
    (async() => {
      const user_ = await AsyncStorage.getItem('user');
      setUser(JSON.parse(user_))
    })()
  }, [])

  const pickImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permission required', 'Permission to access the media library is required.');
      return;
    }

    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: false,
      aspect: [4, 4],
      quality: 1,
    });

    if (!result.canceled) {
      setProfilePhoto(result.assets[0].uri);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    if (!username || !profilePhoto || !dataParse?.phone) return

    const baseName = 'avatar-' + dataParse.phone + '.jpeg'
    const contentType = 'image/jpeg';

    const response = await fetch(profilePhoto);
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

    const { data, error } = await supabase.storage
      .from('avatars')
      .upload(baseName, uploadBody, { contentType, upsert: true });

    if (error) {
      console.log('Supabase upload error object:', error);
      Alert.alert('Ada kesalahan!', 'Gagal Mengupload Gambar!', [{text: "Ok"}])
      return;
    }

    const { data: publicUrlData, error: urlError } = supabase.storage
      .from('avatars')
      .getPublicUrl(baseName);

    if (urlError) {
      console.log('getPublicUrl error:', urlError);
      Alert.alert('Ada kesalahan!', 'Gagal mengubah data!', [{text: "Ok"}])
      return;
    }

    let id = ''

    id = user.id;
    user.img = publicUrlData.publicUrl;
    user.fullname = _.startCase(username);

    if (user?.metadata){
      id = user.metadata.sub
      user.metadata.fullname = _.startCase(username)
      user.metadata.img = publicUrlData.publicUrl
    }

    const { data: dataUser, error: errorUser } = await supabase
      .from('customers')
      .update({
        fullname: _.startCase(username),
        img: publicUrlData.publicUrl
      })
      .eq('id', id)

    if (errorUser) {
      Alert.alert('Ada kesalahan!', 'Gagal mengubah data!', [{text: "Ok"}])
      return;
    }

    AsyncStorage.setItem('user', JSON.stringify(user));
    await FileSystem.deleteAsync(
      FileSystem.cacheDirectory,
      { idempotent: true }
    );
    setLoading(false);
    Alert.alert('', 'Data berhasil diubah!', [{text: "Ok"}])
    page.replace('/beranda_user/user');
    return;
    
  };

  return (
    <SafeAreaView className="flex-1 bg-white px-6">
      <Modal
        visible={loading}
        transparent={true}
        animationType='fade'
      >
        <View className='flex-1 bg-black/40 justify-center items-center'>
          <Image source={require('../../assets/loading.gif')} width={50} height={50} />
        </View>
      </Modal>
      {/* Header */}
      <View className="items-center mt-6">
        <Text className="text-3xl font-bold text-gray-800">Edit Profile</Text>
      </View>

      {/* Foto Profil */}
      <View className="items-center mt-8">
        <Pressable
          className="w-32 h-32 rounded-full items-center justify-center overflow-hidden border-2 border-gray-300"
          onPress={pickImage}
        >
          <Avatar
            src={profilePhoto}
            size={120}
          />
        </Pressable>
        <Text className="mt-2 text-blue-500 font-normal text-lg">Ubah Foto</Text>
      </View>

      {/* Username */}
      <View className="mt-10">
        <Text className="text-gray-700 font-normal mb-2">Nama Lengkap</Text>
        <TextInput
          value={_.startCase(username)}
          onChangeText={setUsername}
          placeholder="Enter username"
          className="border mt-2 border-gray-300 rounded-lg px-4 py-3 text-base text-gray-800"
        />
      </View>

      {/* Tombol Simpan */}
      <TouchableOpacity
        onPress={handleSave}
        className="bg-blue-600 py-5 rounded-lg mt-10"
      >
        <Text className="text-white text-center font-semibold text-base">
          Simpan Perubahan
        </Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}
