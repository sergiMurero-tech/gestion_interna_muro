import { BrowserRouter } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import ErrorBoundary from './components/ErrorBoundary'
import Dialogos from './components/Dialogos'
import App from './App'

export default function Root() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
        <Dialogos />
      </BrowserRouter>
    </ErrorBoundary>
  )
}
