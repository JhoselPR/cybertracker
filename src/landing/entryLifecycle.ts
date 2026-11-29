interface Disposable {
  dispose(): void
}

/**
 * Tears down the landing scene after its entry flight and always hands over to the workspace.
 * A failing dispose must never strand the user on a landing that has already faded out.
 */
export function finishSceneEntry(scene: Disposable, onComplete: () => void): void {
  try {
    scene.dispose()
  } catch {
    // The context is being discarded anyway; completing the entry matters more than a clean teardown.
  } finally {
    onComplete()
  }
}
