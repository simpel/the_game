/**
 * The Android app has its Firebase file (android/app/google-services.json; docs/push.md). Without it, asking Google for
 * a token crashes the app, so nothing is offered there. tools/appBundle.ts checks that the two agree.
 */
export const ANDROID_PUSH: boolean = false;
