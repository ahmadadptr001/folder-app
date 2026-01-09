import { Tabs } from 'expo-router';
import CustomTabBar from '../../components/CustomTabBar';
import HomeNav from '../../components/icons/HomeNav';
import SettingNav from '../../components/icons/SettingNav';
import TimeNav from '../../components/icons/TimeNav';

export default function RootUserLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: 'red'
        }
      }}
      tabBar={(props) => <CustomTabBar {...props} />}
    >
      <Tabs.Screen
        name="riwayat"
        options={{
          title: 'Riwayat',
          tabBarIcon: ({ color }) => <TimeNav fill={color} />,
        }}
      />

      <Tabs.Screen
        name="beranda"
        options={{
          title: '',
          tabBarIcon: () => <HomeNav fill="#ffffff" />,
        }}
      />

      <Tabs.Screen
        name="user"
        options={{
          title: 'Profil',
          tabBarIcon: ({ color }) => <SettingNav fill={color} />,
        }}
      />
    </Tabs>
  );
}
