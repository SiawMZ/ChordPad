// Fullscreen and sideways lock: hides the browser and Android bars for more room.
// Both need a tap to start them, and some browsers refuse; that is fine.
export async function goFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' })
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape')
  } catch { /* not allowed here: carry on in the normal view */ }
}
