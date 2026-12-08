import type { CapacitorConfig } from '@capacitor/cli'

const serverUrl = process.env.CAPACITOR_SERVER_URL || 'http://10.0.2.2:3000'
const isHttp = serverUrl.startsWith('http://')

let host = '10.0.2.2'
try {
  host = new URL(serverUrl).host
} catch {
  // Keep default host
}

const config: CapacitorConfig = {
  appId: 'com.sprout.navigation',
  appName: '=v=',
  webDir: 'capacitor-web',
  server: {
    url: serverUrl,
    cleartext: isHttp,
    allowNavigation: [host],
  },
  android: {
    allowMixedContent: isHttp,
  },
}

export default config
