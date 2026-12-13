// Local-only builds don't need to load Firebase to open the floor, take
// attendance or log motions. Configured builds use the original integrations.
const [broadcast, attendance] = import.meta.env.VITE_FIREBASE_API_KEY
  ? await Promise.all([import("./services/LiveSessionService"), import("./hooks/useCloudAttendance")])
  : [];

const localAttendance = { connected: false, sync() {} };
export const useCloudAttendance = attendance?.default ?? (() => localAttendance);
export const LiveSessionService = broadcast?.default ?? { getActiveSessionId: () => null };
