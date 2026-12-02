import { createRoot } from 'react-dom/client'
import { App } from './App'
// Archivo variável com eixo de largura (embutida no app, funciona offline)
import '@fontsource-variable/archivo/wdth.css'
import './estilos.css'

createRoot(document.getElementById('raiz')!).render(<App />)
