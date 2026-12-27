// The public half of the key that signs over-the-air updates: baked into the apps (capacitor.config.ts), which refuse
// any bundle not signed with the other half. Written by `pnpm app:key`; empty, the apps never update over the air.
// An app keeps the key it was built with: after changing it, installed apps update through the stores only.
export const UPDATE_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArIKmUEQRFqCY6FPpgJAztM2XdVgHaLQ6pepLnoAA6D0S8BxbR0nhn7kAtV8o4rbwOeNlvMJr5X3y8KOoiR7trHm4LJi330bd9ZJBiF25F6fK4fcVL0ItxJQIlwXMs+to5Lw2enYWMH49lWChPBB/RdoE66pKXeaMvOUAVRO0V5MHPr94JWsZiVk7vEbXZIemDyyHgN/ilIlFJ8gHSBSMg8KrRb6uhkSzqzZd9MxEIpKDEQEma0z/8KN9Vj8kQEIgHVbAiyEMe9dIXep72/GDhSG3xN3qVpA0ISgm6XRQoRW/gUOMyeuo2ybAHnuc9iwN8+W6tCv8HVQV26oV5ZFXlQIDAQAB';
