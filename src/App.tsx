import { Header } from './components/Header'
import { AuthPage } from './components/AuthPage'
import { Dashboard } from './components/Dashboard'
import { EventsListPage } from './components/EventsListPage'
import { SettingsPage } from './components/SettingsPage'
import { ToastContainer } from './components/Toast'
import { useAppStore } from './store/appStore'

function App() {
  const { mode, view } = useAppStore()

  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      {mode === 'none' ? <AuthPage /> : view === 'dashboard' ? <Dashboard /> : view === 'events' ? <EventsListPage /> : <SettingsPage />}
      <footer className="border-t border-[var(--line)] py-4 px-6 text-center text-xs text-[var(--muted)] bg-white">
        Данные обрабатываются в вашем браузере и уходят только в Google Calendar API (чтение).
      </footer>
      <ToastContainer />
    </div>
  )
}

export default App
