import { Tabs } from "expo-router";
import React from "react";

import { GlowTabBar } from "@/components/GlowTabBar";

export default function TabLayout() {
  return (
    <Tabs
      tabBar={(props) => <GlowTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Home" }} />
      <Tabs.Screen name="checkin" options={{ title: "Check In" }} />
      <Tabs.Screen name="journal" options={{ title: "Journal" }} />
      <Tabs.Screen name="challenges" options={{ title: "Challenges" }} />
      <Tabs.Screen name="sage" options={{ title: "Sage" }} />
      <Tabs.Screen name="sleep" options={{ title: "Sleep" }} />
      <Tabs.Screen name="insights" options={{ href: null }} />
    </Tabs>
  );
}
