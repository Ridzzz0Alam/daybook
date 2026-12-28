/**
 * Switch for the copy of all tasks in the browser, and for opening and installing Daybook without a connection. Off unless set to exactly
 * "true". Read when the app is built. It goes away with 005-T4c.
 */
export function isDeviceCopyEnabled(): boolean {
  return process.env.DEVICE_COPY_ENABLED === "true";
}
