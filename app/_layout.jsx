import { GluestackUIProvider } from '@/components/ui/gluestack-ui-provider';
import '@/global.css';
import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { CopilotProvider } from 'react-native-copilot';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AuthProvider } from '../lib/AuthProvider'; // pastikan path sesuai

import { Platform } from 'react-native';


export default function RootLayout() {
  const [offsetVertical, setOffsetVertical] = useState(0);
  
  useEffect(() => {
    if (Platform.OS === 'android') {
      setOffsetVertical(40)
    }
  }, [])

  return (
      <GluestackUIProvider className='bg-primary'>
        <SafeAreaProvider className='bg-primary'>
        <SafeAreaView style={{flex: 1}} className="flex-1 bg-primary">
          <CopilotProvider
          verticalOffset={offsetVertical}
            overlay='svg'
            tooltipStyle={{ backgroundColor: '#fff', borderRadius: 12, opacity: 1 }}
            animationDuration={700}
            labels={{
              previous: 'Kembali',
              next: 'Lanjut',
              skip: 'Lewati',
              finish: 'Oke',
            }}
            buttonStyle={{opacity: 1}}
          >
            <AuthProvider>
              <Stack
                screenOptions={{
                  headerShown: false,
                }}
              />
            </AuthProvider>
          </CopilotProvider>
        </SafeAreaView>
      </SafeAreaProvider>
      </GluestackUIProvider>

  
  );
}
