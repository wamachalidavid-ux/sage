#!/usr/bin/env node
if (!process.env.EXPO_TOKEN) {
  console.warn(
    '\nWarning: EXPO_TOKEN is not set. Mobile preview may not work. ' +
    'Add your Expo token to Replit Secrets.\n'
  );
}
