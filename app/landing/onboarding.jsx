import { onboardingData } from '@/data/onboardingData';
import { useRouter } from 'expo-router';
import LottieView from 'lottie-react-native';
import { ArrowRightIcon } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Dimensions, Pressable, Text, View } from 'react-native';
import Animated, {
  Extrapolate,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');

/* =======================
   SLIDE COMPONENT
======================= */
function OnboardingSlide({ item, index, scrollX }) {
  const rStyle = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];

    return {
      opacity: interpolate(scrollX.value, input, [0, 1, 0], Extrapolate.CLAMP),
    };
  });

  return (
    <View style={{ width }} className="flex-1 items-center justify-center px-6">
      <Animated.View style={rStyle} className="items-center">
        <LottieView
          source={item.animation}
          autoPlay
          loop
          style={{ width: 300, height: 300 }}
        />

        <Text className="text-[28px] font-extrabold text-[#064E3B] text-center mt-6">
          {item.title}
        </Text>

        <Text className="text-[15px] text-[#065F46] text-center mt-3 px-6">
          {item.description}
        </Text>
      </Animated.View>
    </View>
  );
}

/* =======================
   PAGINATION DOT
======================= */
function PaginationDot({ index, scrollX }) {
  const rDot = useAnimatedStyle(() => {
    const input = [(index - 1) * width, index * width, (index + 1) * width];

    return {
      width: interpolate(scrollX.value, input, [8, 26, 8], Extrapolate.CLAMP),
      opacity: interpolate(
        scrollX.value,
        input,
        [0.4, 1, 0.4],
        Extrapolate.CLAMP
      ),
    };
  });

  return (
    <Animated.View
      style={[
        {
          height: 8,
          borderRadius: 4,
          backgroundColor: '#059669',
          marginHorizontal: 6,
        },
        rDot,
      ]}
    />
  );
}

/* =======================
   MAIN COMPONENT
======================= */
export default function Onboarding() {
  const router = useRouter();
  const flatListRef = useRef(null);
  const [currentIndex, setCurrentIndex] = useState(0);

  const scrollX = useSharedValue(0);

  const handleNext = () => {
    if (currentIndex < onboardingData.length - 1) {
      flatListRef.current.scrollToIndex({ index: currentIndex + 1 });
    } else {
      router.replace('/autentikasi/masuk');
    }
  };

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollX.value = e.contentOffset.x;
    },
  });

  // Bola besar muncul di halaman kedua
  const bgBall = useAnimatedStyle(() => {
    const input = [width * 0, width * 1, width * 2];
    return {
      opacity: interpolate(scrollX.value, input, [0, 1, 1], Extrapolate.CLAMP),
      transform: [
        {
          scale: interpolate(
            scrollX.value,
            input,
            [1, 2, 5],
            Extrapolate.CLAMP
          ),
        },
      ],
    };
  });

  return (
    <View className="flex-1 bg-[#F7FFFA]">
      {/* Bola besar background hanya di halaman kedua
      <Animated.View
        className="bg-emerald-100"
        style={[
          {
            position: 'absolute',
            width: 400,
            height: 400,
            borderRadius: 200,
            bottom: -150,
            right: -150,
          },
          bgBall,
        ]}
      /> */}

      {/* SLIDES */}
      <Animated.FlatList
        ref={flatListRef}
        data={onboardingData}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => item.id}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={(e) => {
          setCurrentIndex(Math.round(e.nativeEvent.contentOffset.x / width));
        }}
        getItemLayout={(_, index) => ({
          length: width,
          offset: width * index,
          index,
        })}
        renderItem={({ item, index }) => (
          <OnboardingSlide item={item} index={index} scrollX={scrollX} />
        )}
      />

      {currentIndex === onboardingData.length - 1 ? (
        <Pressable
          onPress={handleNext}
          className="absolute bottom-40 self-center px-12 py-4 rounded-full bg-emerald-500 border-4 border-emerald-700 shadow-lg active:opacity-90"
        >
          <Text className="text-white font-bold text-lg tracking-wide">
            Mulai
          </Text>
        </Pressable>
      ) : (
        <View className='flex-row items-center gap-1 bottom-40 justify-center'>
          <Text className='text-gray-400 text-light'>Geser</Text>
           <ArrowRightIcon color={'#9ca3af'} size={10}/>
        </View>
      )}

      {/* PAGINATION */}
      <View className="absolute bottom-8 flex-row self-center">
        {onboardingData.map((_, i) => (
          <PaginationDot key={i} index={i} scrollX={scrollX} />
        ))}
      </View>
    </View>
  );
}
