# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

React, TypeScript, Vite, Tailwind CSS, MediaPipe Tasks Vision, and Three.js.

## Users

People evaluating experimental webcam-driven spatial interaction in a modern desktop or mobile browser.

## Product Purpose

Cybertracker 1.0 turns stabilized RGB-webcam hand gestures into a local three-object spatial workspace. It demonstrates palm materialization, targeting, grab/release, relative visual depth, quaternion rotation, and two-hand scaling without claiming metric depth or true 3D tracking.

## Capabilities and Constraints

Cybertracker tracks up to two hands and recognizes open palm, fist, point, pinch, and victory poses. CORE, CUBE, and ORB keep independent transforms and can be selected, hidden, or reset through the HUD. The system uses one camera lifecycle, interaction runtime, spatial engine, Three.js renderer, and renderer animation loop. Camera permission, a secure context, first-load model downloads, and WebGL2 are required. It has no physics, persistence, backend, multiplayer, environment reconstruction, or additional ML.

## Brand Commitments

Minimal black fullscreen camera surface with a restrained experimental cyberpunk accent. Operational truth, readable states, and direct recovery take priority over decorative claims.

## Product Principles

- Keep tracking, gesture, interaction, workspace, and rendering responsibilities separate.
- Preserve raw model coordinates until shared projection boundaries.
- Keep high-frequency transforms out of React state.
- Treat depth as relative visual evidence, never metric measurement.
- Degrade camera, tracking, and WebGL failures independently where possible.
