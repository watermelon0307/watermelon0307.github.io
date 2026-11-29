import { useEffect, useState } from 'react'
import { useStore } from './store/useStore'
import Onboarding from './screens/Onboarding'
import HomeScreen from './screens/HomeScreen'
import StatusBar from './components/StatusBar'
import IncomingCall from './components/IncomingCall'
import { useProactiveEngine } from './engine/proactive'

import Messages from './apps/Messages'
import XApp from './apps/XApp'
import Moments from './apps/Moments'
import Music from './apps/Music'
import Camera from './apps/Camera'
import Profile from './apps/Profile'
import Settings from './apps/Settings'
import Album from './apps/Album'
import CocktailApp from './apps/CocktailApp'

const APPS = {
  messages: Messages,
  x: XApp,
  moments: Moments,
  music: Music,
  camera: Camera,
  profile: Profile,
  settings: Settings,
  album: Album,
  cocktail: CocktailApp,
}

export default function App() {
  const onboarded = useStore((s) => s.onboarded)
  const theme = useStore((s) => s.settings.theme)
  const incomingCall = useStore((s) => s.incomingCall)
  const [route, setRoute] = useState('home')

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  useProactiveEngine()

  const ActiveApp = APPS[route]

  return (
    <div className="device-stage">
      <div className="device" style={{ background: 'var(--phone-bg)' }}>
        <div className="notch" />
        {!onboarded ? (
          <Onboarding />
        ) : (
          <>
            <StatusBar />
            {route === 'home'
              ? <HomeScreen onOpen={setRoute} />
              : <ActiveApp onBack={() => setRoute('home')} go={setRoute} />}
            {incomingCall && <IncomingCall />}
          </>
        )}
      </div>
    </div>
  )
}
