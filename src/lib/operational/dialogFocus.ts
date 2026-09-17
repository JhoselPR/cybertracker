export function wrappedDialogFocusIndex(length: number, currentIndex: number, backwards: boolean): number | null {
  if (length <= 0) return null
  if (backwards && currentIndex <= 0) return length - 1
  if (!backwards && currentIndex >= length - 1) return 0
  return null
}
