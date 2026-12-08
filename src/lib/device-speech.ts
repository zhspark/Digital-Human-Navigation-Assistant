'use client'

import { Capacitor, registerPlugin } from '@capacitor/core'

interface NativeSpeechPlugin {
  checkPermissions(): Promise<MicrophonePermission>
  requestPermissions(): Promise<MicrophonePermission>
  startListening(options: { language: string }): Promise<{ transcript: string }>
  stopListening(): Promise<void>
}

export type MicrophonePermissionState = 'prompt' | 'prompt-with-rationale' | 'granted' | 'denied'
type MicrophonePermission = { microphone: MicrophonePermissionState }

const NativeSpeech = registerPlugin<NativeSpeechPlugin>('NativeSpeech')

export function hasNativeSpeech(): boolean {
  return Capacitor.isNativePlatform()
}

export function getPreferredSpeechLanguage(): string {
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('zh')) {
    return 'zh-CN'
  }
  return 'en-US'
}

export async function checkMicrophonePermission(): Promise<MicrophonePermissionState> {
  const { microphone } = await NativeSpeech.checkPermissions()
  return microphone
}

export async function requestMicrophonePermission(): Promise<MicrophonePermissionState> {
  const { microphone } = await NativeSpeech.requestPermissions()
  return microphone
}

export async function startNativeSpeech(language = getPreferredSpeechLanguage()): Promise<string> {
  const { transcript } = await NativeSpeech.startListening({ language })
  return transcript
}

export async function stopNativeSpeech(): Promise<void> {
  await NativeSpeech.stopListening()
}
