'use client'

import {
  ArrowLeft,
  Check,
  ChevronRight,
  Compass,
  Crosshair,
  History,
  Home,
  LogOut,
  Map,
  Menu,
  MessageCircleMore,
  Mic,
  Palette,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Square,
  UserRound,
  Volume2,
  X,
} from 'lucide-react'
import dynamic from 'next/dynamic'
import { FormEvent, useEffect, useRef, useState } from 'react'
import { getDeviceLocation } from '@/lib/device-location'
import {
  checkMicrophonePermission,
  getPreferredSpeechLanguage,
  hasNativeSpeech,
  requestMicrophonePermission,
  startNativeSpeech,
  stopNativeSpeech,
  type MicrophonePermissionState,
} from '@/lib/device-speech'

const MapPanel = dynamic(() => import('./navigator-map'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-[#eaf6f1] text-sm font-medium text-[#5f7e72]">
      Opening the map…
    </div>
  ),
})

type PersonaState = 'idle' | 'listening' | 'thinking' | 'speaking'
type Destination = { name: string; lat: number; lng: number } | null
type Personality = 'Energetic' | 'Gentle' | 'Professional'
type Appearance = 'Mint' | 'Sky' | 'Peach'
type UiStyle = 'Fresh Mint' | 'Warm Cream' | 'Night Mode'

const quickCommands = [
  { label: 'Where am I now?', icon: Crosshair },
  { label: "Today's weather and temperature", icon: Sparkles },
  { label: 'What attractions are nearby?', icon: Compass },
]

const menuItems = [
  {
    label: 'Companion personality',
    caption: 'Energetic, gentle, professional',
    icon: MessageCircleMore,
  },
  { label: 'Companion appearance', caption: 'Outfit and color', icon: UserRound },
  { label: 'Interface style', caption: 'Fresh Mint', icon: Palette },
  { label: 'Account settings', caption: 'Security and privacy', icon: ShieldCheck },
  { label: 'Navigation history', caption: 'Your 12 latest trips', icon: History },
]

export function NavigatorApp() {
  const [activeTab, setActiveTab] = useState<'home' | 'map'>('home')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [persona, setPersona] = useState<PersonaState>('idle')
  const [message, setMessage] = useState("Hi, I'm V.\nWhere would you like to go?")
  const [query, setQuery] = useState('')
  const [destination, setDestination] = useState<Destination>(null)
  const [location, setLocation] = useState({ lat: 39.9042, lng: 116.4074 })
  const [locationStatus, setLocationStatus] = useState<'locating' | 'located' | 'denied'>(
    'locating',
  )
  const [speechSupported, setSpeechSupported] = useState(false)
  const [voicePressed, setVoicePressed] = useState(false)
  const [microphonePermission, setMicrophonePermission] = useState<
    MicrophonePermissionState | 'unavailable' | 'unknown'
  >('unknown')
  const [activeSetting, setActiveSetting] = useState<string | null>(null)
  const [personality, setPersonality] = useState<Personality>('Energetic')
  const [appearance, setAppearance] = useState<Appearance>('Mint')
  const [uiStyle, setUiStyle] = useState<UiStyle>('Fresh Mint')
  const listeningTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const voicePressActiveRef = useRef(false)
  const nativeSpeechActiveRef = useRef(false)

  useEffect(() => {
    setSpeechSupported(
      hasNativeSpeech() || 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window,
    )
    if (hasNativeSpeech()) {
      void checkMicrophonePermission()
        .then(setMicrophonePermission)
        .catch(() => setMicrophonePermission('unavailable'))
    }
    return () => {
      if (listeningTimer.current) clearTimeout(listeningTimer.current)
      recognitionRef.current?.abort()
      if (nativeSpeechActiveRef.current) void stopNativeSpeech()
      recognitionRef.current = null
      voicePressActiveRef.current = false
      nativeSpeechActiveRef.current = false
    }
  }, [])

  const enableMicrophone = async () => {
    try {
      const permission = await requestMicrophonePermission()
      setMicrophonePermission(permission)
      if (permission === 'granted') {
        setMessage('Microphone enabled. Press and hold the voice button to talk to V.')
      } else {
        setMessage('Microphone access is off. Enable it in Android Settings to use voice input.')
      }
    } catch {
      setMicrophonePermission('unavailable')
      setMessage('Microphone permission could not be opened on this version of the app.')
    }
  }

  useEffect(() => {
    void getDeviceLocation()
      .then((nextLocation) => {
        setLocation(nextLocation)
        setLocationStatus('located')
      })
      .catch(() => setLocationStatus('denied'))
  }, [])

  const askXiaoya = async (prompt: string) => {
    setPersona('thinking')
    setMessage('Let me think…')
    try {
      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, location, personality }),
      })
      const data = (await response.json()) as { reply?: string; error?: string }
      if (!response.ok) throw new Error(data.error || 'Request failed')
      setPersona('speaking')
      setMessage(data.reply || "I'm ready to go.")
      window.setTimeout(() => setPersona('idle'), 3600)
    } catch (error) {
      setPersona('idle')
      setMessage(
        error instanceof Error && error.message !== 'Request failed'
          ? error.message
          : 'I lost the signal for a moment. Could you ask me again?',
      )
    }
  }

  const searchPlace = async (event?: FormEvent) => {
    event?.preventDefault()
    const search = query.trim()
    if (!search) return
    setPersona('thinking')
    setMessage(`Searching for “${search}”…`)
    try {
      const response = await fetch(`/api/places?q=${encodeURIComponent(search)}`)
      const data = (await response.json()) as {
        places?: Array<{ name: string; address?: string; lat: number; lng: number }>
        error?: string
      }
      if (!response.ok) throw new Error(data.error || 'Place search failed')
      const place = data.places?.[0]
      if (!place) throw new Error('未找到匹配的地点，请换个关键词试试')
      setDestination(place)
      setActiveTab('map')
      setPersona('speaking')
      setMessage(`Found it! Planning your route to ${place.name}.`)
      window.setTimeout(() => setPersona('idle'), 3200)
    } catch (error) {
      setPersona('idle')
      setMessage(
        error instanceof Error && error.message
          ? error.message
          : "I couldn't find that place. Try a more specific name.",
      )
    }
  }

  const startListening = () => {
    if (voicePressActiveRef.current) return
    voicePressActiveRef.current = true
    setVoicePressed(true)
    setPersona('listening')
    setMessage("I'm listening… Release when you're done.")

    if (hasNativeSpeech()) {
      nativeSpeechActiveRef.current = true
      void startNativeSpeech()
        .then((transcript) => {
          if (!transcript.trim()) return
          setQuery(transcript)
          void askXiaoya(transcript)
        })
        .catch(() => {
          setPersona('idle')
          setMessage("I didn't catch that. Please check microphone permission and try again.")
        })
        .finally(() => {
          nativeSpeechActiveRef.current = false
        })
      return
    }

    const SpeechRecognitionCtor =
      (
        window as typeof window & {
          SpeechRecognition?: new () => SpeechRecognitionLike
          webkitSpeechRecognition?: new () => SpeechRecognitionLike
        }
      ).SpeechRecognition ??
      (
        window as typeof window & {
          webkitSpeechRecognition?: new () => SpeechRecognitionLike
        }
      ).webkitSpeechRecognition

    if (!SpeechRecognitionCtor) {
      setMessage("Keep holding, then use search if this browser doesn't support voice input.")
      return
    }

    const recognition = new SpeechRecognitionCtor()
    let receivedTranscript = false
    let recognitionFailed = false
    recognitionRef.current = recognition
    recognition.lang = getPreferredSpeechLanguage()
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript
      if (transcript) {
        receivedTranscript = true
        setQuery(transcript)
        void askXiaoya(transcript)
      }
    }
    recognition.onerror = (event) => {
      recognitionFailed = true
      recognitionRef.current = null
      setPersona('idle')
      const code = event?.error
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setMessage('麦克风权限未开启，请在浏览器地址栏允许麦克风访问。')
      } else if (code === 'network') {
        setMessage('浏览器语音服务连接失败（Chrome 依赖 Google 语音服务），可改用顶部搜索框。')
      } else if (code === 'no-speech') {
        setMessage('没有检测到语音，请按住按钮说话后再松开。')
      } else {
        setMessage("I didn't catch that. Please try again.")
      }
    }
    recognition.onend = () => {
      recognitionRef.current = null
      if (!receivedTranscript && !recognitionFailed) {
        setPersona('idle')
        setMessage("I didn't hear anything. Press and hold while you speak.")
      }
    }

    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setPersona('idle')
      setMessage("Voice input couldn't start. Please try again.")
    }
  }

  const stopListening = () => {
    if (!voicePressActiveRef.current) return
    voicePressActiveRef.current = false
    setVoicePressed(false)

    if (listeningTimer.current) {
      clearTimeout(listeningTimer.current)
      listeningTimer.current = null
    }

    if (nativeSpeechActiveRef.current) {
      setPersona('thinking')
      setMessage('Processing what you said…')
      void stopNativeSpeech()
      return
    }

    const recognition = recognitionRef.current
    if (!recognition) {
      setPersona('idle')
      setMessage("Voice recognition isn't available here. Try search or a quick command.")
      return
    }

    setPersona('thinking')
    setMessage('Processing what you said…')
    recognition.stop()
  }

  return (
    <main className="app-shell">
      <div
        className={`phone-frame ${
          uiStyle === 'Warm Cream' ? 'ui-warm' : uiStyle === 'Night Mode' ? 'ui-night' : 'ui-mint'
        }`}
      >
        <header className="top-bar">
          <button
            className="icon-button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open profile"
          >
            <Menu size={21} strokeWidth={2.2} />
          </button>
          <form className="search-bar" onSubmit={searchPlace}>
            <Search size={18} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a destination or ask V"
              aria-label="Search destinations"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={16} />
              </button>
            )}
          </form>
          <button className="avatar-mini" onClick={() => setDrawerOpen(true)} aria-label="Profile">
            V
          </button>
        </header>

        <section className="screen-content">
          {activeTab === 'home' ? (
            <HomeView
              persona={persona}
              voicePressed={voicePressed}
              message={message}
              speechSupported={speechSupported}
              microphonePermission={microphonePermission}
              appearance={appearance}
              locationStatus={locationStatus}
              onListenStart={startListening}
              onListenEnd={stopListening}
              onEnableMicrophone={enableMicrophone}
              onCommand={askXiaoya}
            />
          ) : (
            <div className="map-screen">
              <div className="map-heading">
                <div>
                  <span className="eyebrow">Travel with V</span>
                  <h2>{destination ? `To ${destination.name}` : 'Explore nearby'}</h2>
                </div>
                {destination && (
                  <button className="clear-route" onClick={() => setDestination(null)}>
                    End route
                  </button>
                )}
              </div>
              <MapPanel
                destination={destination}
                initialLocation={location}
                onLocationChange={setLocation}
                onDestinationChange={(nextDestination) => {
                  setDestination(nextDestination)
                  setMessage('Pin placed. Drag it to fine-tune your destination.')
                }}
                onAsk={(text) => void askXiaoya(text)}
              />
              <div className="map-assistant">
                <div className="map-assistant-face">V</div>
                <div>
                  <strong>{persona === 'thinking' ? 'Planning…' : 'V is with you'}</strong>
                  <span>{message.replace('\n', ' ')}</span>
                </div>
                <Volume2 size={18} />
              </div>
            </div>
          )}
        </section>

        <nav className="bottom-nav" aria-label="Main navigation">
          <button
            className={activeTab === 'home' ? 'active' : ''}
            onClick={() => setActiveTab('home')}
          >
            <Home size={21} />
            <span>Home</span>
          </button>
          <button
            className={activeTab === 'map' ? 'active' : ''}
            onClick={() => setActiveTab('map')}
          >
            <Map size={21} />
            <span>Map</span>
          </button>
        </nav>

        {drawerOpen && (
          <>
            <button
              className="drawer-scrim"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close profile"
            />
            <aside className="profile-drawer">
              <div className="drawer-handle" />
              <div className="drawer-title">
                <button
                  onClick={() => {
                    if (activeSetting) setActiveSetting(null)
                    else setDrawerOpen(false)
                  }}
                  aria-label="Back"
                >
                  <ArrowLeft size={21} />
                </button>
                <strong>{activeSetting ?? 'Profile'}</strong>
                <button aria-label="Settings">
                  <Settings2 size={20} />
                </button>
              </div>
              {activeSetting ? (
                <SettingsPanel
                  title={activeSetting}
                  personality={personality}
                  appearance={appearance}
                  uiStyle={uiStyle}
                  onPersonality={setPersonality}
                  onAppearance={setAppearance}
                  onUiStyle={setUiStyle}
                />
              ) : (
                <>
                  <div className="profile-card">
                    <div className="profile-avatar">L</div>
                    <div>
                      <div className="profile-name">
                        lucky <span>Ready to go</span>
                      </div>
                      <p>Account: lucky</p>
                      <p>ID: NAVI 208615 · Female</p>
                    </div>
                    <ChevronRight size={20} />
                  </div>
                  <div className="drawer-section-label">My digital companion</div>
                  <div className="drawer-menu">
                    {menuItems.map(({ label, caption, icon: Icon }) => (
                      <button key={label} onClick={() => setActiveSetting(label)}>
                        <span className="menu-icon">
                          <Icon size={19} />
                        </span>
                        <span>
                          <strong>{label}</strong>
                          <small>{caption}</small>
                        </span>
                        <ChevronRight size={18} />
                      </button>
                    ))}
                  </div>
                  <button className="logout-button">
                    <LogOut size={18} /> Sign out
                  </button>
                </>
              )}
              <p className="drawer-version">=v= · v1.0.0</p>
            </aside>
          </>
        )}
      </div>
    </main>
  )
}

function SettingsPanel({
  title,
  personality,
  appearance,
  uiStyle,
  onPersonality,
  onAppearance,
  onUiStyle,
}: {
  title: string
  personality: Personality
  appearance: Appearance
  uiStyle: UiStyle
  onPersonality: (value: Personality) => void
  onAppearance: (value: Appearance) => void
  onUiStyle: (value: UiStyle) => void
}) {
  if (title === 'Navigation history') {
    return (
      <div className="settings-panel">
        <p className="settings-intro">Your recent journeys are ready whenever you need them</p>
        <div className="history-list">
          {[
            ['National Museum', 'Today 09:20 · 4.2 km'],
            ['Riverside Park', 'Yesterday 18:35 · 7.8 km'],
            ['Central Station', 'Nov 15 · 12.6 km'],
          ].map(([place, detail]) => (
            <div key={place}>
              <span>
                <History size={17} />
              </span>
              <p>
                <strong>{place}</strong>
                <small>{detail}</small>
              </p>
              <ChevronRight size={17} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (title === 'Account settings') {
    return (
      <div className="settings-panel">
        <p className="settings-intro">Account and privacy details are shown only on your device</p>
        <div className="account-details">
          <div>
            <span>Name</span>
            <strong>lucky</strong>
          </div>
          <div>
            <span>Account</span>
            <strong>lucky</strong>
          </div>
          <div>
            <span>User ID</span>
            <strong>NAVI 208615</strong>
          </div>
          <div>
            <span>Gender</span>
            <strong>Female</strong>
          </div>
        </div>
        <div className="secure-note">
          <ShieldCheck size={18} /> Navigation privacy protection is on
        </div>
      </div>
    )
  }

  const options =
    title === 'Companion personality'
      ? (['Energetic', 'Gentle', 'Professional'] as Personality[])
      : title === 'Companion appearance'
        ? (['Mint', 'Sky', 'Peach'] as Appearance[])
        : (['Fresh Mint', 'Warm Cream', 'Night Mode'] as UiStyle[])
  const current =
    title === 'Companion personality'
      ? personality
      : title === 'Companion appearance'
        ? appearance
        : uiStyle
  const descriptions: Record<string, string> = {
    Energetic: 'Upbeat replies and encouragement',
    Gentle: 'Calm company and patient reminders',
    Professional: 'Clear, route-first guidance',
    Mint: "V's fresh signature look",
    Sky: 'A bright travel-ready look',
    Peach: 'A warm and playful look',
    'Fresh Mint': 'Light and bright by default',
    'Warm Cream': 'Soft and welcoming tones',
    'Night Mode': 'A dark theme for night travel',
  }

  const select = (option: string) => {
    if (title === 'Companion personality') onPersonality(option as Personality)
    else if (title === 'Companion appearance') onAppearance(option as Appearance)
    else onUiStyle(option as UiStyle)
  }

  return (
    <div className="settings-panel">
      <p className="settings-intro">Changes apply instantly. You can switch back anytime.</p>
      <div className="option-list">
        {options.map((option) => (
          <button
            key={option}
            className={current === option ? 'selected' : ''}
            onClick={() => select(option)}
          >
            <span className={`option-swatch swatch-${option}`} />
            <span>
              <strong>{option}</strong>
              <small>{descriptions[option]}</small>
            </span>
            {current === option && <Check size={18} />}
          </button>
        ))}
      </div>
    </div>
  )
}

interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event?: { error?: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

function HomeView({
  persona,
  voicePressed,
  message,
  speechSupported,
  microphonePermission,
  appearance,
  locationStatus,
  onListenStart,
  onListenEnd,
  onEnableMicrophone,
  onCommand,
}: {
  persona: PersonaState
  voicePressed: boolean
  message: string
  speechSupported: boolean
  microphonePermission: MicrophonePermissionState | 'unavailable' | 'unknown'
  appearance: Appearance
  locationStatus: 'locating' | 'located' | 'denied'
  onListenStart: () => void
  onListenEnd: () => void
  onEnableMicrophone: () => Promise<void>
  onCommand: (command: string) => Promise<void>
}) {
  const [localTime, setLocalTime] = useState<Date | null>(null)

  useEffect(() => {
    const updateTime = () => setLocalTime(new Date())
    updateTime()
    const timer = window.setInterval(updateTime, 1000)
    return () => window.clearInterval(timer)
  }, [])

  const localDateLabel = localTime
    ? localTime.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
      })
    : 'Local time'
  const localTimeLabel = localTime
    ? localTime.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : '--:--'
  const hour = localTime?.getHours() ?? 12
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="home-screen">
      <div className="greeting">
        <span>
          {locationStatus === 'locating'
            ? 'Locating your position…'
            : locationStatus === 'located'
              ? 'Location ready · Light breeze'
              : 'Location access needed'}
        </span>
        <h1>{greeting}, lucky</h1>
        <p className="local-time">
          {localDateLabel} · {localTimeLabel}
        </p>
      </div>
      <div className={`companion-stage ${persona} avatar-${appearance}`}>
        <div className="speech-bubble">
          <span>{message}</span>
          {persona === 'thinking' && <i className="typing-dots">•••</i>}
        </div>
        <DigitalHuman state={persona} appearance={appearance} />
        <div className="stage-shadow" />
        <span className="leaf leaf-one" />
        <span className="leaf leaf-two" />
      </div>
      <div className="quick-section">
        <div className="section-heading">
          <span>Quick commands</span>
          <small>Tap to ask</small>
        </div>
        <div className="quick-grid">
          {quickCommands.map(({ label, icon: Icon }) => (
            <button key={label} onClick={() => void onCommand(label)}>
              <span>
                <Icon size={18} />
              </span>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="voice-area">
        <button
          className={`voice-button ${voicePressed ? 'active' : ''}`}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return
            event.currentTarget.setPointerCapture(event.pointerId)
            onListenStart()
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId)
            }
            onListenEnd()
          }}
          onPointerCancel={onListenEnd}
          onLostPointerCapture={onListenEnd}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={(event) => {
            if ((event.key === ' ' || event.key === 'Enter') && !event.repeat) {
              event.preventDefault()
              onListenStart()
            }
          }}
          onKeyUp={(event) => {
            if (event.key === ' ' || event.key === 'Enter') {
              event.preventDefault()
              onListenEnd()
            }
          }}
          aria-label="Press and hold to talk to V"
          aria-pressed={voicePressed}
        >
          {voicePressed ? <Square size={21} fill="currentColor" /> : <Mic size={26} />}
          <span className="voice-ring ring-one" />
          <span className="voice-ring ring-two" />
        </button>
        <strong>{voicePressed ? 'Listening… release to send' : 'Press and hold to talk'}</strong>
        <small>
          {speechSupported ? 'Keep holding while you speak' : 'You can also use search above'}
        </small>
        {hasNativeSpeech() && microphonePermission !== 'granted' && (
          <button
            className="microphone-permission-button"
            onClick={() => void onEnableMicrophone()}
          >
            <Mic size={14} />
            {microphonePermission === 'denied' ? 'Open microphone permission' : 'Enable microphone'}
          </button>
        )}
      </div>
    </div>
  )
}

function DigitalHuman({ state, appearance }: { state: PersonaState; appearance: Appearance }) {
  const shirtColor =
    appearance === 'Sky' ? '#77BEEB' : appearance === 'Peach' ? '#F39C9D' : '#7AD7B0'
  return (
    <svg
      className="digital-human"
      viewBox="0 0 280 320"
      role="img"
      aria-label="Cute digital companion V"
    >
      <path
        d="M89 259c-8 7-18 15-23 25 15 2 27-3 35-12M191 259c8 7 18 15 23 25-15 2-27-3-35-12"
        fill="none"
        stroke="#315A4B"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M95 230c-15 10-24 26-23 53h136c1-27-8-43-23-53"
        fill="#fff"
        stroke="#315A4B"
        strokeWidth="6"
      />
      <path
        d="M111 236c3 14 13 23 29 23s26-9 29-23v-25h-58z"
        fill="#FFD8BD"
        stroke="#315A4B"
        strokeWidth="6"
      />
      <path
        d="M75 284c3-25 13-42 35-51 8 13 18 20 30 20s22-7 30-20c22 9 32 26 35 51"
        fill={shirtColor}
      />
      <path
        d="M140 253v31M112 237l28 16 28-16"
        fill="none"
        stroke="#EAFBF4"
        strokeWidth="6"
        strokeLinecap="round"
      />
      <path d="M77 143c-5-44 17-84 62-86 47-2 71 36 66 86" fill="#284B41" />
      <path
        d="M73 146c-8 7-7 27 4 32 7 3 13-1 17-7h92c4 6 10 10 17 7 11-5 12-25 4-32"
        fill="#FFD8BD"
        stroke="#315A4B"
        strokeWidth="6"
      />
      <path
        d="M87 133c0-42 21-66 53-66s53 24 53 66v30c0 37-25 65-53 65s-53-28-53-65z"
        fill="#FFE3CC"
        stroke="#315A4B"
        strokeWidth="6"
      />
      <path
        d="M84 136c5-44 20-65 58-66 29 0 49 20 53 53-14-2-28-15-36-28-17 19-40 31-75 41z"
        fill="#315A4B"
      />
      <path
        d="M122 159c-7-5-15-5-21 0M158 159c7-5 15-5 21 0"
        fill="none"
        stroke="#315A4B"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {state === 'listening' ? (
        <>
          <path
            d="M106 168q8 10 16 0M158 168q8 10 16 0"
            fill="none"
            stroke="#315A4B"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M181 156c18-9 29 3 20 17"
            fill="none"
            stroke="#71CDA7"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M190 147c26-11 39 11 26 31"
            fill="none"
            stroke="#A9E7CE"
            strokeWidth="4"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <ellipse cx="112" cy="168" rx="6" ry="8" fill="#315A4B" />
          <ellipse cx="168" cy="168" rx="6" ry="8" fill="#315A4B" />
          <circle cx="114" cy="166" r="2" fill="white" />
          <circle cx="170" cy="166" r="2" fill="white" />
        </>
      )}
      <ellipse cx="101" cy="187" rx="10" ry="5" fill="#F5A7A0" opacity=".55" />
      <ellipse cx="179" cy="187" rx="10" ry="5" fill="#F5A7A0" opacity=".55" />
      {state === 'speaking' ? (
        <ellipse cx="140" cy="195" rx="9" ry="7" fill="#B55E5D" />
      ) : (
        <path
          d="M132 193q8 8 16 0"
          fill="none"
          stroke="#B55E5D"
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}
      <path
        d="M128 60c-1-17 10-31 26-36 4 17-3 32-26 36z"
        fill="#7AD7B0"
        stroke="#315A4B"
        strokeWidth="5"
      />
      <path
        d="M137 57c8-13 20-18 35-15-3 15-14 23-35 15z"
        fill="#A9E7CE"
        stroke="#315A4B"
        strokeWidth="5"
      />
      <path d="M111 222q29 12 58 0" fill="none" stroke="#F0C9AC" strokeWidth="4" />
    </svg>
  )
}
