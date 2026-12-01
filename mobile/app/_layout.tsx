import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { MenuProvider } from '../src/menu-draft';
import { colors } from '../src/ui';
import { LocalApiProvider } from '../src/local/local-provider';

export default function RootLayout() {
  return (
    <LocalApiProvider>
      <StatusBar style="dark" />
      <MenuProvider>
        <Stack screenOptions={{ contentStyle: { backgroundColor: colors.bg }, headerTintColor: colors.ink, headerStyle: { backgroundColor: colors.bg }, headerShadowVisible: false }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="ingredient" options={{ title: '维护食材' }} />
          <Stack.Screen name="recipe" options={{ title: '菜谱' }} />
          <Stack.Screen name="menu" options={{ title: '本餐菜单' }} />
        </Stack>
      </MenuProvider>
    </LocalApiProvider>
  );
}
