import { lazy, type ComponentType } from 'react'

type WorkspaceModule = { default: ComponentType }
export type WorkspaceLoader = () => Promise<WorkspaceModule>

export interface WorkspaceBoundary {
  Component: ReturnType<typeof lazy>
  preload: WorkspaceLoader
}

export function createWorkspaceBoundary(loader: WorkspaceLoader): WorkspaceBoundary {
  let pending: Promise<WorkspaceModule> | undefined
  const preload = () => {
    pending ??= loader()
    return pending
  }
  return { Component: lazy(preload), preload }
}
