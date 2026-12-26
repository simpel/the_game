// The public half of the key that signs over-the-air updates: baked into the apps (capacitor.config.ts), which refuse
// any bundle not signed with the other half. Written by `pnpm app:key`; empty, the apps never update over the air.
// An app keeps the key it was built with: after changing it, installed apps update through the stores only.
export const UPDATE_KEY = '';
