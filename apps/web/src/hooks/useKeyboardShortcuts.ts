import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'

export function useKeyboardShortcuts() {
  const navigate = useNavigate()

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Only trigger with Ctrl/Cmd key held
      if (!(e.ctrlKey || e.metaKey)) return
      // Don't trigger when typing in inputs
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return

      switch (e.key.toLowerCase()) {
        case 'n':
          if (e.shiftKey) { e.preventDefault(); navigate('/bills/new') } // Ctrl+Shift+N = new bill
          else { e.preventDefault(); navigate('/invoices/new') } // Ctrl+N = new invoice
          break
        case 'p':
          e.preventDefault()
          navigate('/payments/new') // Ctrl+P = new payment
          break
        case 'b':
          e.preventDefault()
          navigate('/bills/new') // Ctrl+B = new bill
          break
        case 'r':
          e.preventDefault()
          navigate('/reconciliation') // Ctrl+R = reconciliation
          break
        case 'd':
          e.preventDefault()
          navigate('/') // Ctrl+D = dashboard
          break
        case '/':
          e.preventDefault()
          navigate('/reports') // Ctrl+/ = reports
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [navigate])
}
