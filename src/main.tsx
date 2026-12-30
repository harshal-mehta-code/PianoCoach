import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/gabarito'
import '@fontsource-variable/figtree'
import './styles.css'
import { App } from './ui/App.tsx'

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
