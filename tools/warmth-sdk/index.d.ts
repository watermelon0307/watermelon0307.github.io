/** SDK 1. App code may request a review. No token, row or role ever crosses the boundary. */
export type Capability = 'notes.propose' | 'agenda.propose'
export interface Manifest {
  api: 1
  id: string
  version: string
  permissions: Capability[]
}
export interface Package {
  schema: 'warmth.app'
  schemaVersion: 1
  name: string
  author?: string
  description?: string
  icon?: {emoji:string, color:string}
  sdk: Manifest
  html: string
}
export interface Launch {
  readonly id: string
  readonly version: string
  readonly api: 1
  readonly preview: boolean
  readonly permissions: readonly Capability[]
}
export interface Note { title:string, text:string }
export interface Reminder { title:string, /** UTC epoch in milliseconds. */ due:number }
export type Result = Promise<Readonly<{ok:true}>>
export interface WarmthClient {
  readonly info: Launch
  proposeNote(input:Note): Result
  proposeReminder(input:Reminder): Result
}
declare global {
  interface Window { readonly WarmthSDK?: WarmthClient }
}

/** Delegation for one application only. Requires all three signatures. */
export interface Handoff {
  readonly format: 'warmth.handoff/1'
  readonly issuer: string
  readonly app: string
  readonly seq: number
  readonly version: string
  readonly previous: string
  readonly replacement: string
  readonly nonce: string
  readonly expires: number
  readonly request: string
  readonly approval: string
  readonly activation: string
}

/** Public export only. These records contain no secret or automatic grant. */
export interface SignedRelease {
  readonly pkg: Package
  readonly history?: ReadonlyArray<Handoff>
  readonly seal: Readonly<{
    format: 'warmth.release/1'
    issuer: string
    rights: 'original' | 'licensed'
    pin: string
    key: string
    signature: string
  }>
}
