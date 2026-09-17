export function watchMediaStreamEnd(stream: MediaStream, onEnded: () => void): () => void {
  let active = true
  const handleEnded = () => {
    if (!active) return
    active = false
    cleanup()
    onEnded()
  }
  const tracks = stream.getVideoTracks()
  const cleanup = () => tracks.forEach((track) => track.removeEventListener('ended', handleEnded))
  tracks.forEach((track) => track.addEventListener('ended', handleEnded, { once: true }))
  return () => {
    active = false
    cleanup()
  }
}
