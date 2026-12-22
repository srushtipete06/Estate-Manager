import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.srushti.estatemanager",
  appName: "Estate Manager",
  webDir: "dist",
  server: {
    // App pages load from https://localhost inside the Android WebView.
    androidScheme: "https",
  },
};

export default config;
